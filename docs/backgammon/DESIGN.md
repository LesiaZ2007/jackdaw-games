# Backgammon

**Look.** A plum leather case with a lilac felt field, rose and slate-blue points and a doubling cube
in the tray, lying on a pale striped cloth (night colors in dark mode). It's seen from straight above,
so it's as big as the screen allows. Ivory's checkers are cream, Ebony's near black, both with the
same eight-petal rosette. Each player's name lies on the cloth by their own side of the board. No
boxes.

**On a phone** held upright the case is turned on end, with your home board nearest you. That makes
every checker nearly half as big again as it would be lying across. On a laptop or a TV it lies
across, with the points numbered as the last moves are written.

**3D.** `ui/scene.ts` on the shared board engine (`@jackdaw/boards/solid`). The Flat button, reduced
motion, or a device without WebGL shows the same case drawn flat (`ui/table.tsx`), and so does the
lobby.

**Controls.** Checkers that can move have a gold ring. Tap one to lift it, and the points it can reach
turn gold with a faint checker on them; tap one, or drag the checker there. A near miss goes to the
nearest place that would do something. Undo takes back a step at a time and Done sends the turn. The
points where the last turn's checkers landed are outlined in gold.

**Motion.** Dice are thrown in from the roller's side and stay, faded, until the next throw. Checkers
are carried through the open middle, touching down at each stop. A hit checker is knocked up, turns
over twice and lands on the bar. A stack of more than five goes on top of the first five, with its
count on it. The cube turns over in the air when it's offered, and lies in front of whoever has to
answer.

**What to do next.** The board says it in one place, on the board: "Tap to roll" with dice that shake
from the moment of the tap, then "Tap a ringed checker", "Tap a gold point" and "Tap Done". A roll with
no legal move says so and shows the dice that couldn't be played. "Your home" and the chevrons in the
felt show which way your checkers go, and each side reads how many steps it still has to go.
The doubling cube is off unless the table turns it on.
