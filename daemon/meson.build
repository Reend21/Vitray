libsystemd_dep = dependency('libsystemd', required: false)

if libsystemd_dep.found()
  executable(
    'metro-bridge',
    'metro-bridge.cpp',
    dependencies: [libsystemd_dep],
    install: true,
  )
else
  message('libsystemd (sd-bus) development headers not found; skipping metro-bridge daemon target.')
endif
