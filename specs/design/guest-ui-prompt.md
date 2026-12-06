# Prompt for a designer AI

Paste everything below the line into the other designer. Do not add a dark theme, a photo hero, or a point-of-sale cart.

---

You are redesigning the guest UI of Abyssinia Booking, a site for reserving hotel rooms and restaurant tables in Addis Ababa. English and Amharic are both first-class. The product already has a working isometric restaurant floor. Match that floor. Do not invent a second visual language.

## Palette

Use only these hex values on guest pages. They are the Bole Kitchen floor.

- Page canvas: `#f6f7f9`
- Cards, header, footer, search bar, table tops: `#ffffff`
- Hairlines and walls: `#e7edf3`
- Ink (titles, prices, primary button): `#0f172a`
- Muted text: `#475569`
- Free chairs and the active Stay/Dine pill: `#3b82f6`
- Taken chairs: `#ef4444`
- Pending hold: `#eab308`
- Selected table and the Live dot: `#22c55e`
- Offline: `#cbd5e1`

Forbidden on guest pages: navy `#0b1326`, cyan glow, glass blur, dark cards, cream or beige paper, purple gradients, stock-photo heroes, decorative map pins.

Type: Inter for UI, Noto Sans Ethiopic for Amharic. One size step between title and body. Buttons say the action ("Search", "Reserve this table"). No emoji as the only label.

## What the guest does

1. Land on a light page. Search by Stay or Dine, subcity, check-in, check-out, and guests.
2. Open a hotel. The floor is still a flat SVG room map. Recolor the page chrome to this palette. Do not redraw hotel rooms as restaurant tables.
3. Open a restaurant whose floor `scene` is `isometric`. The existing 3D room stays: white floor, low gray walls, tables and chairs, plants. Blue chairs are free, red are taken, amber are pending. A green check sits above the selected table. A white card on the right shows the table name, seat count, price in ETB, the reservation window, and "Reserve this table". That button creates the existing reservation lock. There is no drink or food cart.
4. Merchant and admin screens stay on the old dark theme until a separate pass. Do not restyle them in this guest pass.

## Landing page, already started

The home route is light. Keep this structure:

- White sticky header: wordmark, Hotels, Restaurants, EN / አማ, Sign in, Register.
- Title, Amharic line, one muted sentence.
- White search slab. Active category is blue. Search button is ink, not cyan.
- A note that names the three floor colors, plus a card that opens Bole Kitchen (`44444444-4444-4444-4444-444444444444`) with the selected dates.
- Results as white cards: name, subcity, category, rating, price. Empty search does not invent a fake count of hotels.
- Area buttons: Bole, Kazanchis, Old Airport, Piassa. They run the same search.
- White footer.

## Behavior you must not break

- Search calls `GET /v1/properties/search` with `subcity`, `category` (`stay` or `dine`), `checkIn`, `checkOut` as `YYYY-MM-DD`.
- Typing "Addis Ababa" searches subcity Bole. That is the demo data.
- Property links keep `checkIn` and `checkOut`. The property API accepts those query params.
- Dine floors are drawn from each room's `layout`: `x`, `z`, `rotation` degrees clockwise, `shape` (`square`, `rect`, `round`), `seats` 1–12. Positions are meters from the floor center. `width` and `depth` are the room size in meters.
- Stay floors stay `scene: svg` and highlight SVG zones. Rooms without a layout are not placed in 3D.
- Copy lives in `apps/web/messages/en.json` and `apps/web/messages/am.json`. Add keys to both.

## Do not add

- An order cart, menu checkout, or "4 × 0.60" line items.
- Drag-to-edit tables. That is a later merchant tool.
- A second 3D style. The floor component is `apps/web/src/components/dine/IsometricFloor.tsx`.
