export function platformAutoSuspensionEnabled() {
  return process.env.PLATFORM_AUTO_SUSPENSION_ENABLED === 'true'
}
