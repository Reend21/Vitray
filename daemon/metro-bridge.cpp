#include <systemd/sd-bus.h>

#include <algorithm>
#include <atomic>
#include <cerrno>
#include <csignal>
#include <cstdlib>
#include <cstring>
#include <filesystem>
#include <fstream>
#include <iostream>
#include <sstream>
#include <string>
#include <unistd.h>
#include <vector>

namespace fs = std::filesystem;

namespace
{

std::atomic<bool> g_running{true};

void handle_signal(int)
{
    g_running.store(false);
}

struct DesktopApp
{
    std::string id;
    std::string name;
    std::string exec;
    std::string icon;
    std::string categories;
    bool terminal{false};
};

struct CpuSample
{
    unsigned long long idle{0};
    unsigned long long total{0};
};

std::string json_escape(const std::string &input)
{
    std::string out;
    out.reserve(input.size() + 8);
    for (char c : input)
    {
        switch (c)
        {
        case '"':
            out += "\\\"";
            break;
        case '\\':
            out += "\\\\";
            break;
        case '\b':
            out += "\\b";
            break;
        case '\f':
            out += "\\f";
            break;
        case '\n':
            out += "\\n";
            break;
        case '\r':
            out += "\\r";
            break;
        case '\t':
            out += "\\t";
            break;
        default:
            out += c;
            break;
        }
    }
    return out;
}

std::string strip_exec_field_codes(std::string cmd)
{
    const char *codes[] = {"%f", "%F", "%u", "%U", "%d", "%D", "%n", "%N", "%i", "%c", "%k", "%v", "%m"};
    for (const char *code : codes)
    {
        size_t pos = 0;
        while ((pos = cmd.find(code, pos)) != std::string::npos)
        {
            cmd.erase(pos, std::strlen(code));
        }
    }
    while (!cmd.empty() && cmd.back() == ' ')
    {
        cmd.pop_back();
    }
    return cmd;
}

bool parse_desktop_file(const fs::path &path, DesktopApp &out)
{
    std::ifstream file(path);
    if (!file.is_open())
    {
        return false;
    }

    bool in_desktop_entry = false;
    bool no_display = false;
    bool hidden = false;
    std::string type;
    std::string line;

    while (std::getline(file, line))
    {
        if (!line.empty() && line.back() == '\r')
        {
            line.pop_back();
        }
        if (line.empty() || line[0] == '#')
        {
            continue;
        }
        if (line.front() == '[' && line.back() == ']')
        {
            in_desktop_entry = (line == "[Desktop Entry]");
            continue;
        }
        if (!in_desktop_entry)
        {
            continue;
        }

        const auto eq = line.find('=');
        if (eq == std::string::npos)
        {
            continue;
        }

        const std::string key = line.substr(0, eq);
        const std::string val = line.substr(eq + 1);

        if (key == "Type")
        {
            type = val;
        }
        else if (key == "Name" && out.name.empty())
        {
            out.name = val;
        }
        else if (key == "Exec" && out.exec.empty())
        {
            out.exec = strip_exec_field_codes(val);
        }
        else if (key == "Icon" && out.icon.empty())
        {
            out.icon = val;
        }
        else if (key == "Categories" && out.categories.empty())
        {
            out.categories = val;
        }
        else if (key == "NoDisplay")
        {
            no_display = (val == "true" || val == "1");
        }
        else if (key == "Hidden")
        {
            hidden = (val == "true" || val == "1");
        }
        else if (key == "Terminal")
        {
            out.terminal = (val == "true" || val == "1");
        }
    }

    if (type != "Application" || no_display || hidden || out.name.empty() || out.exec.empty())
    {
        return false;
    }

    out.id = path.filename().string();
    return true;
}

class MetroBridgeState
{
  public:
    MetroBridgeState()
    {
        refresh_apps();
        prev_cpu_ = read_cpu_sample();
    }

    size_t refresh_apps()
    {
        std::vector<DesktopApp> indexed;
        std::vector<fs::path> search_dirs = {
            "/usr/share/applications",
            "/usr/local/share/applications",
        };
        if (const char *home = std::getenv("HOME"))
        {
            search_dirs.emplace_back(fs::path(home) / ".local/share/applications");
        }

        std::error_code ec;
        for (const auto &dir : search_dirs)
        {
            if (!fs::exists(dir, ec) || !fs::is_directory(dir, ec))
            {
                continue;
            }
            for (const auto &entry : fs::recursive_directory_iterator(dir, fs::directory_options::skip_permission_denied, ec))
            {
                if (!entry.is_regular_file(ec) || entry.path().extension() != ".desktop")
                {
                    continue;
                }
                DesktopApp app;
                if (parse_desktop_file(entry.path(), app))
                {
                    indexed.push_back(std::move(app));
                }
            }
        }

        std::sort(indexed.begin(), indexed.end(), [](const DesktopApp &a, const DesktopApp &b) {
            return a.name < b.name;
        });

        apps_ = std::move(indexed);
        return apps_.size();
    }

    std::string apps_json() const
    {
        std::ostringstream os;
        os << '[';
        for (size_t i = 0; i < apps_.size(); ++i)
        {
            if (i > 0)
            {
                os << ',';
            }
            const auto &a = apps_[i];
            os << "{\"id\":\"" << json_escape(a.id)
               << "\",\"name\":\"" << json_escape(a.name)
               << "\",\"exec\":\"" << json_escape(a.exec)
               << "\",\"icon\":\"" << json_escape(a.icon)
               << "\",\"categories\":\"" << json_escape(a.categories)
               << "\",\"terminal\":" << (a.terminal ? "true" : "false") << '}';
        }
        os << ']';
        return os.str();
    }

    std::string metrics_json()
    {
        const CpuSample curr = read_cpu_sample();
        const unsigned long long delta_total = (curr.total > prev_cpu_.total) ? (curr.total - prev_cpu_.total) : 0;
        const unsigned long long delta_idle = (curr.idle > prev_cpu_.idle) ? (curr.idle - prev_cpu_.idle) : 0;
        prev_cpu_ = curr;

        double cpu_pct = 0.0;
        if (delta_total > 0)
        {
            cpu_pct = 100.0 * static_cast<double>(delta_total - delta_idle) / static_cast<double>(delta_total);
        }

        unsigned long long mem_total_kb = 0;
        unsigned long long mem_avail_kb = 0;
        std::ifstream meminfo("/proc/meminfo");
        std::string key;
        unsigned long long val = 0;
        std::string unit;
        while (meminfo >> key >> val >> unit)
        {
            if (key == "MemTotal:")
            {
                mem_total_kb = val;
            }
            else if (key == "MemAvailable:")
            {
                mem_avail_kb = val;
            }
            if (mem_total_kb > 0 && mem_avail_kb > 0)
            {
                break;
            }
        }

        const unsigned long long mem_used_kb = (mem_total_kb > mem_avail_kb) ? (mem_total_kb - mem_avail_kb) : 0;
        const double mem_pct = (mem_total_kb > 0)
                                   ? (100.0 * static_cast<double>(mem_used_kb) / static_cast<double>(mem_total_kb))
                                   : 0.0;

        std::ostringstream os;
        os.precision(1);
        os << std::fixed
           << "{\"cpuPercent\":" << cpu_pct
           << ",\"memUsedMB\":" << (mem_used_kb / 1024)
           << ",\"memTotalMB\":" << (mem_total_kb / 1024)
           << ",\"memPercent\":" << mem_pct << '}';
        return os.str();
    }

    bool launch_app(const std::string &desktop_id) const
    {
        for (const auto &app : apps_)
        {
            if (app.id == desktop_id)
            {
                pid_t pid = fork();
                if (pid == 0)
                {
                    setsid();
                    const std::string cmd = app.terminal ? ("kitty -e " + app.exec) : app.exec;
                    execl("/bin/sh", "sh", "-c", cmd.c_str(), nullptr);
                    _exit(127);
                }
                return pid > 0;
            }
        }
        return false;
    }

  private:
    static CpuSample read_cpu_sample()
    {
        std::ifstream stat("/proc/stat");
        std::string cpu;
        unsigned long long user = 0, nice = 0, sys = 0, idle = 0, iowait = 0, irq = 0, softirq = 0, steal = 0;
        if (stat >> cpu >> user >> nice >> sys >> idle >> iowait >> irq >> softirq >> steal)
        {
            const unsigned long long idle_all = idle + iowait;
            const unsigned long long total = user + nice + sys + idle_all + irq + softirq + steal;
            return CpuSample{idle_all, total};
        }
        return CpuSample{};
    }

    std::vector<DesktopApp> apps_;
    CpuSample prev_cpu_{};
};

int method_get_apps(sd_bus_message *m, void *userdata, sd_bus_error *)
{
    auto *state = static_cast<MetroBridgeState *>(userdata);
    const std::string payload = state->apps_json();
    return sd_bus_reply_method_return(m, "s", payload.c_str());
}

int method_get_metrics(sd_bus_message *m, void *userdata, sd_bus_error *)
{
    auto *state = static_cast<MetroBridgeState *>(userdata);
    const std::string payload = state->metrics_json();
    return sd_bus_reply_method_return(m, "s", payload.c_str());
}

int method_refresh_apps(sd_bus_message *m, void *userdata, sd_bus_error *)
{
    auto *state = static_cast<MetroBridgeState *>(userdata);
    const uint32_t count = static_cast<uint32_t>(state->refresh_apps());
    return sd_bus_reply_method_return(m, "u", count);
}

int method_launch_app(sd_bus_message *m, void *userdata, sd_bus_error *)
{
    auto *state = static_cast<MetroBridgeState *>(userdata);
    const char *desktop_id = nullptr;
    int r = sd_bus_message_read(m, "s", &desktop_id);
    if (r < 0 || !desktop_id)
    {
        return r;
    }
    const int ok = state->launch_app(desktop_id) ? 1 : 0;
    return sd_bus_reply_method_return(m, "b", ok);
}

const sd_bus_vtable bridge_vtable[] = {
    SD_BUS_VTABLE_START(0),
    SD_BUS_METHOD("GetApps", "", "s", method_get_apps, SD_BUS_VTABLE_UNPRIVILEGED),
    SD_BUS_METHOD("GetMetrics", "", "s", method_get_metrics, SD_BUS_VTABLE_UNPRIVILEGED),
    SD_BUS_METHOD("RefreshApps", "", "u", method_refresh_apps, SD_BUS_VTABLE_UNPRIVILEGED),
    SD_BUS_METHOD("LaunchApp", "s", "b", method_launch_app, SD_BUS_VTABLE_UNPRIVILEGED),
    SD_BUS_VTABLE_END,
};

} // namespace

int main()
{
    std::signal(SIGINT, handle_signal);
    std::signal(SIGTERM, handle_signal);

    MetroBridgeState state;
    sd_bus *bus = nullptr;
    sd_bus_slot *slot = nullptr;

    int r = sd_bus_open_user(&bus);
    if (r < 0)
    {
        std::cerr << "[metro-bridge] Failed to connect to user D-Bus: " << std::strerror(-r) << '\n';
        return 1;
    }

    r = sd_bus_add_object_vtable(
        bus,
        &slot,
        "/org/frutigermetro/Bridge",
        "org.frutigermetro.Bridge",
        bridge_vtable,
        &state);
    if (r < 0)
    {
        std::cerr << "[metro-bridge] Failed to register D-Bus vtable: " << std::strerror(-r) << '\n';
        sd_bus_unref(bus);
        return 1;
    }

    r = sd_bus_request_name(bus, "org.frutigermetro.Bridge", 0);
    if (r < 0)
    {
        std::cerr << "[metro-bridge] Failed to acquire org.frutigermetro.Bridge: " << std::strerror(-r) << '\n';
        sd_bus_slot_unref(slot);
        sd_bus_unref(bus);
        return 1;
    }

    std::cout << "[metro-bridge] Listening on org.frutigermetro.Bridge\n";

    while (g_running.load())
    {
        r = sd_bus_process(bus, nullptr);
        if (r < 0)
        {
            std::cerr << "[metro-bridge] D-Bus process error: " << std::strerror(-r) << '\n';
            break;
        }
        if (r > 0)
        {
            continue;
        }
        r = sd_bus_wait(bus, 250000);
        if (r < 0 && r != -EINTR)
        {
            std::cerr << "[metro-bridge] D-Bus wait error: " << std::strerror(-r) << '\n';
            break;
        }
    }

    sd_bus_slot_unref(slot);
    sd_bus_unref(bus);
    return 0;
}
