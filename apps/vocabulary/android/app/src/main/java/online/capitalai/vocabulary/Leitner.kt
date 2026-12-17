package online.capitalai.vocabulary

// Local cards only. Cloud reviews are scheduled by shared/vocabulary-companion/core.mjs.
internal fun nextReview(box: Int, due: Long, correct: Boolean, now: Long): Pair<Int, Long> {
    require(box in 1..5 && due >= 0 && now >= 0)
    if (correct && now < due) return box to due
    val next = if (correct) minOf(5,box + 1) else 1
    return next to Math.addExact(now, 86400000L * (1 shl (next - 1)))
}
