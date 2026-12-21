import type { Vec3 } from '../types'

// Where each room stands. Kept apart from the 3D code so the flat map can use it without loading the 3D engine.
export const ARCHIVE_POS: Vec3 = [-20, 0, -13]
export const TASKS_POS: Vec3 = [20, 0, -13]
export const EXEC_POS: Vec3 = [0, 0, 17]
export const LAB_POS: Vec3 = [-23, 0, 8]
export const MONITOR_POS: Vec3 = [23, 0, 8]
