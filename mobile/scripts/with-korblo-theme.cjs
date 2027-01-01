const { AndroidConfig, withAndroidStyles } = require('expo/config-plugins');

// Korblo steuert beide Paletten selbst. Bei festem Hell darf Android die hellen
// Oberflächen nicht nochmals automatisch abdunkeln und den SVG-Kontrast umkehren.
module.exports = (config) => withAndroidStyles(config, (mod) => {
  const { Styles } = AndroidConfig;
  mod.modResults = Styles.assignStylesValue(mod.modResults, {
    add: true,
    parent: Styles.getAppThemeGroup(),
    name: 'android:forceDarkAllowed',
    value: 'false',
  });
  return mod;
});
