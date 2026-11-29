use crate::game_w3c::Frame;
use redis::AsyncCommands;
use tokio::{sync::watch, time::{self, Duration, MissedTickBehavior}};

pub const AGENT_TTL: u64 = 300;
pub const FRAME_TTL: u64 = 60;

pub struct Runner { frame: Frame }
impl Runner {
    pub fn new() -> Self { Self { frame: Frame::default() } }
    fn tick(&mut self) -> Frame {
        self.frame.seq = self.frame.seq.wrapping_add(1);
        self.frame.angle = (self.frame.angle + 0.025) % std::f64::consts::TAU;
        self.frame
    }
}

pub struct Cache(redis::aio::MultiplexedConnection);
impl Cache {
    pub async fn connect() -> Result<Option<Self>, Box<dyn std::error::Error>> {
        let Ok(url) = std::env::var("U7_CACHE_URL") else { return Ok(None); };
        let client = redis::Client::open(url)?;
        let conn = time::timeout(Duration::from_secs(2), client.get_multiplexed_async_connection()).await??;
        Ok(Some(Self(conn)))
    }
    async fn snapshot(&mut self, frame: Frame) -> redis::RedisResult<()> {
        let value = serde_json::to_string(&frame).expect("finite synthetic frame");
        let _: () = self.0.set_ex("u7:demo:agent", &value, AGENT_TTL).await?;
        let _: () = self.0.set_ex("u7:demo:frame", &value, FRAME_TTL).await?;
        Ok(())
    }
}
pub async fn run(mut runner: Runner, out: watch::Sender<Frame>, cache: Option<Cache>) {
    let mut ticks = time::interval(Duration::from_millis(50));
    ticks.set_missed_tick_behavior(MissedTickBehavior::Skip);
    let cache_rx = out.subscribe();
    // Cache I/O is isolated from the simulation loop and coalesced once per second.
    let cache_task = cache.map(|mut c| tokio::spawn(async move {
        let rx = cache_rx;
        let mut timer = time::interval(Duration::from_secs(1));
        timer.set_missed_tick_behavior(MissedTickBehavior::Skip);
        loop {
            timer.tick().await;
            let snapshot = *rx.borrow();
            if !matches!(time::timeout(Duration::from_millis(500), c.snapshot(snapshot)).await, Ok(Ok(()))) {
                eprintln!("cache_snapshot=NOT_PROVEN");
            }
        }
    }));
    loop {
        ticks.tick().await;
        if out.is_closed() { break; }
        out.send_replace(runner.tick());
    }
    if let Some(task) = cache_task { task.abort(); }
}
