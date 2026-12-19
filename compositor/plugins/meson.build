wayfire_dep = dependency('wayfire', required: false)
wlroots_dep = dependency('wlroots-0.20', required: false)
if not wlroots_dep.found()
  wlroots_dep = dependency('wlroots-0.19', required: false)
endif
if not wlroots_dep.found()
  wlroots_dep = dependency('wlroots-0.18', required: false)
endif
if not wlroots_dep.found()
  wlroots_dep = dependency('wlroots', required: false)
endif
pixman_dep = dependency('pixman-1', required: false)

if wayfire_dep.found() and wlroots_dep.found() and pixman_dep.found()
  shared_module(
    'metro-snap',
    'metro-snap.cpp',
    dependencies: [wayfire_dep, wlroots_dep, pixman_dep],
    install: true,
    install_dir: wayfire_dep.get_variable(pkgconfig: 'plugindir', default_value: join_paths(get_option('libdir'), 'wayfire')),
  )
else
  message('Wayfire/wlroots development headers not found; skipping metro-snap plugin target.')
endif
