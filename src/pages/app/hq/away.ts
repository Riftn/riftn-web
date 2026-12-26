/** The phone app shows HQ inside its own window, where leaving means putting the phone away. */
export const inApp = () => 'ReactNativeWebView' in window;
/** Out of sight and meant to be silent. In a browser HQ stays with you on other tabs, like music does. */
export const away = () => document.hidden && inApp();
