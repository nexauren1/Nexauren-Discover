{{flutter_js}}
{{flutter_build_config}}

_flutter.loader.load({
  onEntrypointLoaded: async function (engineInitializer) {
    const appRunner = await engineInitializer.initializeEngine();
    await appRunner.runApp();
    const splash = document.getElementById('app-loading');
    if (splash) {
      splash.classList.add('hidden');
      window.setTimeout(() => splash.remove(), 320);
    }
  }
});
