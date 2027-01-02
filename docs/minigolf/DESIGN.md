# Mini Golf

One to eight players putt at the same time. Other balls show where friends are playing and pass through your ball. The lowest total wins. Solo players try to finish at par or better.

## Courses

Choose 3, 6, 9 or 18 holes. The default is six Mixed holes. Mixed visits all three places even in a short round. A named course starts at the first hole in that place, then moves on after six holes. Snow wraps to Lawn.

- **Lawn** starts between clipped hedges. Flower beds slow the ball. Bank around a rose garden, time a gate and dodge the windmill.
- **Pier** has striped buoys that kick the ball away. Cross a plank bridge, skirt a tide pool and try the drainpipe.
- **Snow** has slippery ice, snowballs, slopes and a slalom. A bowl around the last cup helps draw the ball in.

Ground textures from Poly Haven, CC0

Each hole has its own width, height and closed outline. Some have a second ring for an island. The same vertices define the turf and the rails. A memoized layer holds the ground, rails and fixed obstacles. The place texture repeats to the screen edges. Night uses a deep blue multiply. The active layer holds the balls, putter, flag and moving obstacles. Reduced motion skips the swing, roll and decorative motion. Gates and paddles still show their positions in steps.

## Putting

Drag back anywhere. A longer pull makes small changes in angle easier. The guide shows the first contact and a short reflection at the current obstacle positions. A slope or moving gate can change the actual path. Release to swing or return to the starting point to cancel. Tap or hold the arrows to aim, adjust the power slider and press Putt. On the keyboard use left and right to aim, up and down for power and Space or Enter to putt.

Half power rolls about 830 units on open turf. Painted rails reflect the ball at the incoming angle and keep 89% of its speed. Pale arrows show the downhill direction. Slopes steer and reduce downhill resistance. Gold strips add speed only in the marked direction. A pipe takes the ball from the ring with the arrow inside to the other ring. A slow ball drops at the lip. A firm ball needs to pass near the center. A fast ball can spin out.

## Timing and score

One putt sends one action with the hole, stroke, angle in tenths of a degree, power from 1 to 100 and strike tick. Stale actions are rejected. The shared simulation advances integer positions and velocities in thousandths of a unit at 120 ticks per second with four substeps per tick. The five-minute obstacle clock includes the short swing before contact. TV playback trails by 1.8 seconds.

Water adds one penalty stroke and restores the last lie. The limit is seven strokes, eight on par 5. A hole ends when everyone finishes or the 60 seconds after the first person finishes run out. Bots never start the clock. Unfinished players take the hole limit. Older rounds keep their hole order and scores. A ball outside the new playable area returns to the tee.
