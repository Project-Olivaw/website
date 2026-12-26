//! A thin door into `olivaw-slam`, for a page: scans in, a pose and a map out. One map at a time.

use nalgebra::Point2;
use olivaw_slam::grid::GridConfig;
use olivaw_slam::{ScanCloud, Slam, SlamConfig};
use std::cell::RefCell;

/// Points one scan may have.
const POINTS: usize = 512;

struct World {
    slam: Slam,
    cloud: ScanCloud,
    scan: Vec<f32>,
    map: Vec<u8>,
    pose: [f64; 3],
}

thread_local!(static WORLD: RefCell<Option<World>> = const { RefCell::new(None) });

fn with<T: Default>(f: impl FnOnce(&mut World) -> T) -> T {
    WORLD.with_borrow_mut(|w| w.as_mut().map(f).unwrap_or_default())
}

/// A new, empty map: `size` cells each way, `cell` metres each, the robot starts in the middle.
#[unsafe(no_mangle)]
pub extern "C" fn start(size: usize, cell: f64) -> bool {
    let mut config = SlamConfig::default();
    let half = size as f64 * cell / 2.0;
    config.grid = GridConfig { resolution_m: cell, width_cells: size, height_cells: size, origin: Point2::new(-half, -half), ..GridConfig::default() };
    // Coarser steps and fewer closed loops than on the car: a phone must keep up, and this flat is small.
    config.matcher.csm.angular_step_rad = 0.005;
    config.matcher.csm.linear_step_m = 0.02;
    config.loop_closure.search_radius_m = 1.0;
    config.loop_closure.verification_window_m = 0.8;
    config.loop_closure.min_node_separation = 40;
    config.keyframes.distance_m = 0.25;
    config.keyframes.angle_rad = 0.2;
    let world = Slam::new(config).ok().map(|slam| World { slam, cloud: ScanCloud::default(), scan: vec![0.0; POINTS * 2], map: vec![0; size * size], pose: [0.0; 3] });
    let fine = world.is_some();
    WORLD.set(world);
    fine
}

/// Where the next scan goes: x and y of up to 512 points, metres, as the sensor sees them.
#[unsafe(no_mangle)]
pub extern "C" fn scan_at() -> *mut f32 {
    WORLD.with_borrow_mut(|w| w.as_mut().map_or(std::ptr::null_mut(), |w| w.scan.as_mut_ptr()))
}

/// Takes the scan in. True when the map changed.
#[unsafe(no_mangle)]
pub extern "C" fn step(points: usize) -> bool {
    with(|w| {
        w.cloud.points.clear();
        w.cloud.points.extend(w.scan.chunks_exact(2).take(points.min(POINTS)).map(|p| Point2::new(f64::from(p[0]), f64::from(p[1]))));
        let before = (w.slam.keyframes().len(), w.slam.loops_closed());
        if let Ok(pose) = w.slam.process_scan(&w.cloud) {
            w.pose = [pose.x, pose.y, pose.theta];
        }
        before != (w.slam.keyframes().len(), w.slam.loops_closed())
    })
}

/// 0: x, 1: y, both in metres, 2: the angle in radians.
#[unsafe(no_mangle)]
pub extern "C" fn pose(which: usize) -> f64 {
    with(|w| w.pose.get(which).copied().unwrap_or_default())
}

#[unsafe(no_mangle)]
pub extern "C" fn keyframes() -> usize {
    with(|w| w.slam.keyframes().len())
}

#[unsafe(no_mangle)]
pub extern "C" fn loops() -> usize {
    with(|w| w.slam.loops_closed())
}

/// The map, one byte for each cell: 0 surely free, 128 not known, 255 surely a wall.
#[unsafe(no_mangle)]
pub extern "C" fn map_at() -> *const u8 {
    WORLD.with_borrow_mut(|w| {
        w.as_mut().map_or(std::ptr::null(), |w| {
            for (byte, odds) in w.map.iter_mut().zip(w.slam.grid().cells()) {
                *byte = (255.0 / (1.0 + (-odds).exp()) + 0.5) as u8;
            }
            w.map.as_ptr()
        })
    })
}
