//! A thin door into the robots' own crates, for a page. One owl and some pairs of eyes, plain numbers in and out,
//! two pictures of 1024 bytes in the layout of an SSD1306 display.
#![no_std]

use buho_core::{Buho, Identity, Trims};
use buho_proto::Eye;
use core::cell::UnsafeCell;
use eyes_core::{Animator, Cue, Expression, Layout, Scene, Telemetry};

#[panic_handler]
fn panic(_: &core::panic::PanicInfo) -> ! {
    core::arch::wasm32::unreachable()
}

const PAIRS: usize = 24;
const PICTURE: usize = 1024;

struct World {
    owl: Option<Buho>,
    pose: [f32; 2],
    eyes: [Option<Animator>; PAIRS],
    line: [u8; 320],
    dots: [u8; PICTURE * 2],
}

struct Cell(UnsafeCell<World>);
// SAFETY: a page has one thread, and no function here calls back into it.
unsafe impl Sync for Cell {}
static WORLD: Cell = Cell(UnsafeCell::new(World { owl: None, pose: [0.0; 2], eyes: [const { None }; PAIRS], line: [0; 320], dots: [0; PICTURE * 2] }));

fn world() -> &'static mut World {
    // SAFETY: see above; every caller is an exported function that returns before the next one runs.
    unsafe { &mut *WORLD.0.get() }
}

/// Where a command goes before `owl_line`, 320 bytes.
#[unsafe(no_mangle)]
pub extern "C" fn line_at() -> *mut u8 {
    world().line.as_mut_ptr()
}

/// Where `owl_draw` and `eyes_draw` leave the left and the right picture.
#[unsafe(no_mangle)]
pub extern "C" fn dots_at() -> *const u8 {
    world().dots.as_ptr()
}

#[unsafe(no_mangle)]
pub extern "C" fn owl_new(seed: u32) {
    let id = Identity { fw: "web", serial: heapless::String::new(), sim: true, reset: "power" };
    world().owl = Some(Buho::new(id, Trims::default(), seed));
}

/// One line of the owl's protocol, as a program on your computer would send it.
#[unsafe(no_mangle)]
pub extern "C" fn owl_line(now: f64, len: usize) {
    let w = world();
    if let Some(owl) = &mut w.owl {
        owl.line(now as u64, &w.line[..len.min(320)]);
        while owl.next_event().is_some() {}
    }
}

/// A hand on its head, or not.
#[unsafe(no_mangle)]
pub extern "C" fn owl_touch(now: f64, down: bool) {
    if let Some(owl) = &mut world().owl {
        owl.touch(now as u64, down);
    }
}

/// One control period: 20 ms on the robot.
#[unsafe(no_mangle)]
pub extern "C" fn owl_tick(now: f64) {
    let w = world();
    if let Some(owl) = &mut w.owl {
        w.pose = owl.tick(now as u64).at;
        while owl.next_event().is_some() {}
        let _ = owl.take_sound();
    }
}

#[unsafe(no_mangle)]
pub extern "C" fn owl_yaw() -> f32 {
    world().pose[0]
}

#[unsafe(no_mangle)]
pub extern "C" fn owl_pitch() -> f32 {
    world().pose[1]
}

#[unsafe(no_mangle)]
pub extern "C" fn owl_asleep() -> bool {
    world().owl.as_ref().is_some_and(Buho::is_asleep)
}

#[unsafe(no_mangle)]
pub extern "C" fn owl_draw(now: f64) {
    let w = world();
    if let Some(owl) = &mut w.owl {
        owl.frame(now as u64);
        for (i, eye) in [Eye::Left, Eye::Right].into_iter().enumerate() {
            let picture = owl.picture(eye);
            for page in 0..8 {
                let mut row = [0; 128];
                picture.draw_page(page, &mut row);
                let at = i * PICTURE + usize::from(page) * 128;
                w.dots[at..at + 128].copy_from_slice(&row);
            }
        }
    }
}

#[unsafe(no_mangle)]
pub extern "C" fn eyes_new(pair: usize, salt: u32) {
    if let Some(slot) = world().eyes.get_mut(pair) {
        *slot = Some(Animator::new(salt));
    }
}

/// Shows an expression by its index, 0 to 19.
#[unsafe(no_mangle)]
pub extern "C" fn eyes_cue(pair: usize, now: u32, expression: u8, seed: u32) {
    if let (Some(Some(eyes)), Some(expression)) = (world().eyes.get_mut(pair), Expression::from_index(expression)) {
        eyes.cue(now, Cue { expression, seed });
    }
}

/// What the robot would report: shares in thousandths, hundredths of a degree, millimetres.
#[unsafe(no_mangle)]
pub extern "C" fn eyes_feel(pair: usize, speed: i32, turn: i32, tilt: i32, distance: i32, bearing: i32, battery: i32) {
    if let Some(Some(eyes)) = world().eyes.get_mut(pair) {
        eyes.set_telemetry(Telemetry {
            speed_permille: speed as i16,
            turn_permille: turn as i16,
            tilt_cdeg: tilt as i16,
            distance_mm: distance as u16,
            bearing_cdeg: bearing as i16,
            battery_permille: battery as u16,
        });
    }
}

/// Draws a pair for a time that never goes back. Returns the expression it shows.
#[unsafe(no_mangle)]
pub extern "C" fn eyes_draw(pair: usize, now: u32) -> u8 {
    let w = world();
    let Some(Some(eyes)) = w.eyes.get_mut(pair) else { return u8::MAX };
    let face = eyes.tick(now);
    for display in 0..2 {
        let scene = Scene::new(&face, &Layout::PAIR, display);
        for page in 0..8 {
            let mut row = [0; 128];
            scene.draw_page(page, &mut row);
            let at = display * PICTURE + usize::from(page) * 128;
            w.dots[at..at + 128].copy_from_slice(&row);
        }
    }
    eyes.expression().index()
}
