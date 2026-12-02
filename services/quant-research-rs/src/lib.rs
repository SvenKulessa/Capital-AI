//! Independent offline Rust arithmetic reference. No providers, filesystem, HTTP or trading.
//! Published golden vectors are shared with the TypeScript quant tests.

#[derive(Clone, Copy)]
pub struct XorShift32 { state: u32 }
impl XorShift32 {
    pub fn new(seed: u32) -> Option<Self> {
        (seed != 0).then_some(Self { state: seed })
    }
    pub fn next_u32(&mut self) -> u32 {
        self.state ^= self.state.wrapping_shl(13);
        self.state ^= self.state >> 17;
        self.state ^= self.state.wrapping_shl(5);
        self.state
    }
}
pub fn block_indices(length: usize, block: usize, horizon: usize, rng: &mut XorShift32) -> Option<Vec<usize>> {
    if length == 0 || block == 0 || block > length || horizon == 0 { return None; }
    let mut out = Vec::with_capacity(horizon);
    while out.len() < horizon {
        let start = (rng.next_u32() as usize) % (length - block + 1);
        for j in 0..block {
            if out.len() == horizon { break; }
            out.push(start + j);
        }
    }
    Some(out)
}
pub fn quantile(mut data: Vec<f64>, level: f64) -> Option<f64> {
    if data.is_empty() || !(level > 0. && level < 1.) || data.iter().any(|v| !v.is_finite()) { return None; }
    data.sort_by(|a,b| a.total_cmp(b));
    let p = (data.len() as f64 - 1.) * level;
    let lo = p.floor() as usize;
    let hi = p.ceil() as usize;
    Some(data[lo] + (data[hi] - data[lo]) * (p - lo as f64))
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn golden_xorshift_seed_42_matches_typescript() {
        let mut r = XorShift32::new(42).unwrap();
        assert_eq!((0..10).map(|_|r.next_u32()).collect::<Vec<_>>(),
            vec![11355432, 2836018348, 476557059, 3648046016, 3759983556,
                 1441438134, 3713466840, 2431644334, 3120216979, 1067267639]);
    }
    #[test]
    fn golden_block_indices_match_typescript() {
        let mut r = XorShift32::new(42).unwrap();
        assert_eq!(block_indices(8,3,7,&mut r), Some(vec![0,1,2,4,5,6,3]));
    }
    #[test]
    fn type_7_interpolated_quantile() {
        assert_eq!(quantile(vec![2.,4.,8.,12.], 0.5), Some(6.));
        assert_eq!(quantile(vec![2.,4.,8.,12.], 0.25), Some(3.5));
    }
    #[test]
    fn invalid_inputs_fail_closed() {
        assert!(XorShift32::new(0).is_none());
        let mut rng = XorShift32::new(42).unwrap();
        assert!(block_indices(4,5,10,&mut rng).is_none());
        assert!(quantile(vec![f64::NAN],0.5).is_none());
    }
}
