# Next tasks (from the player request)

Each big request is split into small steps. A step is done only when the build passes
and I looked at the result in the running game.

## 1. Show the speed
- [x] 1.1 Add a speed panel (dial, needle, number, unit) to `index.html`.
- [x] 1.2 Add a limit line and a D/R gear letter to the panel.
- [x] 1.3 Update the panel every frame from the vehicle speed.
- [x] 1.4 Turn the needle and the arc red when the speed is over the limit.
- [x] 1.5 Move the panel to the top right on a small screen so the touch pads stay clear.

## 2. Pick car or bike only at the start
- [x] 2.1 Make the menu buttons Car and Motorcycle set the choice, not switch it.
- [x] 2.2 Apply the choice when Play (or a map start) is pressed.
- [x] 2.3 Lock the choice after the game starts and ignore the saved vehicle.
- [x] 2.4 Remove the M key and the M touch button.
- [x] 2.5 Keep the choice only for the session; a reload asks again.

## 3. Same direction for both players
- [x] 3.1 Send the vehicle kind (car or bike) with each position update.
- [x] 3.2 Relay the kind on the server.
- [x] 3.3 Rotate the remote car and bike model the same way as the local model, so it does not face backwards.
- [x] 3.4 Load the remote model that matches the kind.

## 4. Fixed driving controls on mobile
- [x] 4.1 Replace the absolute buttons with a grid pad.
- [x] 4.2 Add safe-area spacing and `touch-action: none`.
- [x] 4.3 Use pointer events so a press always releases.
- [x] 4.4 Remove the M button and keep F (exit) and H (repair).

## 5. Buildings
- [x] 5.1 Add a road segment grid and a box-to-road distance test.
- [x] 5.2 Drop every building that touches the asphalt.
- [x] 5.3 Add fixed box colliders for buildings near a road.
- [x] 5.4 Lose speed when the body is blocked, so a wall stops the car.

## 6. Better physics
- [x] 6.1 Engine curve that fades near top speed.
- [x] 6.2 Rolling drag, air drag and braking.
- [x] 6.3 Gravity along the slope (slower uphill, faster downhill).
- [x] 6.4 Bicycle steering model with speed-sensitive lock.
- [x] 6.5 Body pitch on slopes and lean in turns.

## 7. Realistic graphics
- [x] 7.1 Add a graded sky dome with a sun glow instead of a flat colour.
- [x] 7.2 Use the horizon colour for the fog.
- [x] 7.3 Lower the bloom and exposure, soften the shadows.

## Notes
- The world axes still put north on +z and east on +x, so the view is left-right
  mirrored against a compass map. This was not changed here.
