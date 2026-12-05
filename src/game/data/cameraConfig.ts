/** Fixed Flight Edition framing. The saved field retains its historical range for backups. */
export const CAMERA_ZOOM = { min: 0.75, max: 1.75, default: 1.75 } as const;

export function clampCameraZoom(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.max(CAMERA_ZOOM.min, Math.min(CAMERA_ZOOM.max, value))
    : CAMERA_ZOOM.default;
}
