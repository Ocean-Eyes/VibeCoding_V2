# Groundwork references

- Ude-garami: https://www.youtube.com/watch?v=AIlTvZb4RlE (Kodokan / IJF Academy).
  Viewed frames at 4, 8, 13, 20, 30, and 40 seconds. Wrist capture and the
  second hand connecting beneath the arm inform the exercise.
  The requested right-hand wrist grip and left-hand figure-four connection
  are an authored solo adaptation; the opponent's right elbow remains at 90
  degrees with the forearm raised upward, as requested.
  The reference arms use a mounted shoulder frame turned slightly toward the
  right arm, with a rigid 0.41 m shoulder width. The right hand approaches the
  wrist from above; the left waits outside the elbow, passes underneath, then
  connects to the right forearm. Fingers close after the palm reaches its grip.
  The user's diagram specifies the two palm contacts and crossing order. A
  third stage raises the connected left elbow; uke's elbow rotates slightly
  around the fixed shoulder-to-wrist axis without changing bone lengths.
  Camera practice checks a left-elbow rise after the connection, not torque.
  `scripts/bake-ground-contact.mjs` selects continuous elbow paths against the
  same upper-arm, forearm, palm and finger meshes drawn by `throw-render.js`.
  Both bone lengths remain fixed during playback and interpolation. The
  opening shot shows the bent forearm parallel to the mat. Playback runs
  forward and fades at the cuts between the resting shot and the demonstration.
  This is hand-position practice, not a measurement of joint torque or actual contact.
- Kesa-gatame: https://www.youtube.com/watch?v=NDaQuJOFBYk (Kodokan / IJF Academy).
  Viewed frames at 4, 8, 13, 20, 30, and 40 seconds. Right-side seated position,
  split legs, head wrap and captured near arm inform the three stages.
  The camera checks a seated pose and arm positions, not holding pressure.

The 3D models are original instructional approximations, not motion capture or
official Kodokan models. Kesa practice uses an unmodified landscape camera view
with a fixed 2D reference in its lower-right corner. Ude practice shows the lying
opponent and colored reference arms beside the unmodified camera image.

## Four hold demonstrations

Screened 100 public video candidates per hold. Shared URLs were processed once.
MediaPipe analyzed 4,154 frames from 384 of the 397 distinct videos. The
two-person screen required at least three visible torso landmarks and two
visible leg landmarks per person. Visual review excluded introductions, other
techniques and repeated footage from the pose references.

| Technique | Candidates | Videos analyzed | Frames analyzed | Videos with a two-person match |
| --- | ---: | ---: | ---: | ---: |
| Kesa-gatame | 100 | 97 | 990 | 33 |
| Kuzure-kesa-gatame | 100 | 95 | 1,051 | 33 |
| Yoko-shiho-gatame | 100 | 97 | 1,069 | 33 |
| Tate-shiho-gatame | 100 | 98 | 1,058 | 35 |

| Technique | Sources with usable detections | Visual comparison |
| --- | --- | --- |
| Kesa-gatame | [Kodokan](https://www.youtube.com/watch?v=NDaQuJOFBYk), [Efficient Judo](https://www.youtube.com/watch?v=3UnJa3bn0h8), [Welcome Mat](https://www.youtube.com/watch?v=T3qx-f53aD0) | Diagonal torso, split-leg support, and the partner's outer arm open on the mat |
| Kuzure-kesa-gatame | [Kodokan](https://www.youtube.com/watch?v=Q2fb9jaoUFQ), [Korean demonstration](https://www.youtube.com/watch?v=f8xBH7N8KyM), [Judo Básico](https://www.youtube.com/watch?v=6ggYO18mwJE), [additional angle](https://www.youtube.com/watch?v=xU4lzcpQFvI) | Outward step, return of the foot, and lower torso |
| Yoko-shiho-gatame | [Yoko Shiho Gatame](https://www.youtube.com/watch?v=Y42wALvGKvU), [Judo Básico](https://www.youtube.com/watch?v=f012MLrLtGE), [Korean demonstration](https://www.youtube.com/watch?v=4vumF87RsLM) | Torso stays low across the partner's lengthwise axis |
| Tate-shiho-gatame | [Tate Shiho Gatame](https://www.youtube.com/watch?v=Fv7YpX-qei8), [Judo Básico](https://www.youtube.com/watch?v=xCmxHapPwow), [Guga Judô](https://www.youtube.com/watch?v=GDdGg_iMAY8) | Both torsos follow the same axis as the demonstrator lowers |

The Kodokan [Yoko](https://www.youtube.com/watch?v=TT7XJVSEQxA) and
[Tate](https://www.youtube.com/watch?v=55-rFmBx53g) videos were also used for
visual comparison. The 3D rig positions use the visible poses as references.
The scene holds the final pose for inspection from three viewpoints.
For Kesa, the kneeling start, planted knee, leg swing and settled pose
are separately authored and reviewed against the reference footage.
