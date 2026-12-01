// Running inside the HuntCoach iPhone app (Capacitor) vs. a web browser.
import { Capacitor } from '@capacitor/core';

export const isNative = (): boolean => Capacitor.isNativePlatform();

/** The public web address. Links that leave the app (email confirmations, invites) point here. */
export const WEB_URL = 'https://jfulton517.github.io/Hunting-App/';

/** Where emailed links and shared invites should send people. */
export function publicUrl(): string {
  return isNative() ? WEB_URL : window.location.href.split('#')[0].split('?')[0];
}
