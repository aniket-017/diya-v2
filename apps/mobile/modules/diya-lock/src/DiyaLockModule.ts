import { NativeModule, requireOptionalNativeModule } from 'expo';

export interface InstalledApp {
  package: string;
  label: string;
  /** base64 PNG, may be empty */
  icon: string;
}

declare class DiyaLockModule extends NativeModule<{}> {
  setConfig(json: string): void;
  isServiceEnabled(): boolean;
  openAccessibilitySettings(): void;
  openApp(pkg: string): boolean;
  getInstalledApps(): Promise<InstalledApp[]>;
}

/** null in Expo Go / web: the lock needs a development or store build. */
export default requireOptionalNativeModule<DiyaLockModule>('DiyaLock');
