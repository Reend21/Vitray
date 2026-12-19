#include <wayfire/core.hpp>
#include <wayfire/debug.hpp>
#include <wayfire/geometry.hpp>
#include <wayfire/nonstd/wlroots-full.hpp>
#include <wayfire/option-wrapper.hpp>
#include <wayfire/output.hpp>
#include <wayfire/per-output-plugin.hpp>
#include <wayfire/plugin.hpp>
#include <wayfire/seat.hpp>
#include <wayfire/signal-definitions.hpp>
#include <wayfire/toplevel-view.hpp>
#include <wayfire/workarea.hpp>

#include <algorithm>
#include <chrono>
#include <cmath>
#include <string>

namespace metro
{

class metro_snap_plugin_t : public wf::per_output_plugin_instance_t
{
    wf::option_wrapper_t<double> snap_ratio_primary{"metro-snap/snap_ratio_primary"};
    wf::option_wrapper_t<double> snap_ratio_secondary{"metro-snap/snap_ratio_secondary"};
    wf::option_wrapper_t<int> hot_corner_edge_px{"metro-snap/hot_corner_edge_px"};
    wf::option_wrapper_t<std::string> charms_command{"metro-snap/charms_command"};
    wf::option_wrapper_t<std::string> start_corner_command{"metro-snap/start_corner_command"};

    wf::key_callback snap_25_left_cb;
    wf::key_callback snap_75_right_cb;

    std::chrono::steady_clock::time_point last_charms_trigger{};
    std::chrono::steady_clock::time_point last_start_trigger{};
    static constexpr auto trigger_cooldown = std::chrono::milliseconds(450);

    wf::signal::connection_t<wf::input_event_signal<wlr_pointer_motion_event>> on_pointer_motion =
        [this](wf::input_event_signal<wlr_pointer_motion_event> *ev)
    {
        (void)ev;
        handle_hot_corners();
    };

    wf::signal::connection_t<wf::input_event_signal<wlr_pointer_motion_absolute_event>> on_pointer_motion_abs =
        [this](wf::input_event_signal<wlr_pointer_motion_absolute_event> *ev)
    {
        (void)ev;
        handle_hot_corners();
    };

  public:
    void init() override
    {
        auto &core = wf::get_core();
        core.connect(&on_pointer_motion);
        core.connect(&on_pointer_motion_abs);

        snap_25_left_cb = [this](const wf::keybinding_t &) -> bool
        {
            auto view = wf::toplevel_cast(wf::get_core().seat->get_active_view());
            if (!view || view->get_output() != output)
            {
                return false;
            }
            snap_view(view, true);
            return true;
        };

        snap_75_right_cb = [this](const wf::keybinding_t &) -> bool
        {
            auto view = wf::toplevel_cast(wf::get_core().seat->get_active_view());
            if (!view || view->get_output() != output)
            {
                return false;
            }
            snap_view(view, false);
            return true;
        };

        output->add_key(wf::option_wrapper_t<wf::keybinding_t>("<super> KEY_LEFT"), &snap_25_left_cb);
        output->add_key(wf::option_wrapper_t<wf::keybinding_t>("<super> KEY_RIGHT"), &snap_75_right_cb);
    }

    void fini() override
    {
        output->rem_binding(&snap_25_left_cb);
        output->rem_binding(&snap_75_right_cb);
        on_pointer_motion.disconnect();
        on_pointer_motion_abs.disconnect();
    }

  private:
    /**
     * Computes exact Windows 8 Metro Snap geometry:
     * - Primary (left) pane: 25% of workarea width
     * - Secondary (right) pane: remaining 75% of workarea width
     */
    wf::geometry_t compute_metro_geometry(const wf::geometry_t &workarea, bool left_primary) const
    {
        const double ratio = std::clamp(static_cast<double>(snap_ratio_primary), 0.15, 0.50);
        const int primary_width = static_cast<int>(std::round(workarea.width * ratio));
        const int secondary_width = workarea.width - primary_width;

        if (left_primary)
        {
            return wf::geometry_t{
                workarea.x,
                workarea.y,
                primary_width,
                workarea.height,
            };
        }

        return wf::geometry_t{
            workarea.x + primary_width,
            workarea.y,
            secondary_width,
            workarea.height,
        };
    }

    void snap_view(wayfire_toplevel_view view, bool left_primary)
    {
        if (!view || !view->is_mapped())
        {
            return;
        }

        const wf::geometry_t workarea = output->workarea->get_workarea();
        const wf::geometry_t target = compute_metro_geometry(workarea, left_primary);

        // Ensure view is un-fullscreened before applying Metro Snap split
        if (view->pending_fullscreen())
        {
            view->toplevel()->store()->set_fullscreen(false);
        }

        view->set_geometry(target);
    }

    void handle_hot_corners()
    {
        const auto cursor = wf::get_core().get_cursor_position();
        const auto og = output->get_layout_geometry();

        // Check if cursor is inside this output
        if (cursor.x < og.x || cursor.x >= og.x + og.width ||
            cursor.y < og.y || cursor.y >= og.y + og.height)
        {
            return;
        }

        const int local_x = static_cast<int>(cursor.x - og.x);
        const int local_y = static_cast<int>(cursor.y - og.y);
        const int edge = std::max(1, static_cast<int>(hot_corner_edge_px));
        const auto now = std::chrono::steady_clock::now();

        // Windows 8 Right-Edge Hot-Corners (Top-Right or Bottom-Right) -> Charms Bar
        const bool in_right_edge = (local_x >= og.width - edge);
        const bool in_top_or_bottom_corner = (local_y <= edge * 4) || (local_y >= og.height - edge * 4);
        if (in_right_edge && in_top_or_bottom_corner)
        {
            if (now - last_charms_trigger >= trigger_cooldown)
            {
                last_charms_trigger = now;
                const std::string cmd = charms_command;
                if (!cmd.empty())
                {
                    wf::get_core().run(cmd);
                }
            }
            return;
        }

        // Windows 8 Bottom-Left Hot-Corner -> Start Screen
        if (local_x <= edge && local_y >= og.height - edge)
        {
            if (now - last_start_trigger >= trigger_cooldown)
            {
                last_start_trigger = now;
                const std::string cmd = start_corner_command;
                if (!cmd.empty())
                {
                    wf::get_core().run(cmd);
                }
            }
        }
    }
};

} // namespace metro

DECLARE_WAYFIRE_PLUGIN(wf::per_output_plugin_t<metro::metro_snap_plugin_t>);
