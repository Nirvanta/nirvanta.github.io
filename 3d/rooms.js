// One entry per product, in page order. bg / glow / ink are that product's backdrop. A film added to a room
// that isn't listed here gets its own simple room automatically.
// Red and yellow rooms are kept apart: blending one into the other turns the page orange.
window.ROOMS = [
  { id: "amrit", name: "Amrit", kind: "water", client: "Arixa", bg: "#04214a", glow: "#0c5aa8", ink: "#eaf4ff",
    text: "A mousepad for Arixa. Scroll to lift it out of the water, then drag to turn it." },
  { id: "astra", name: "Astra", kind: "light", client: "Arixa", bg: "#0a0b0b", glow: "#3a4244", ink: "#f2f4f3",
    text: "A 40 gram gaming mouse for Arixa. Scroll to turn it, then move your pointer: that is the lamp.",
    touch: "A 40 gram gaming mouse for Arixa. Scroll to turn it, then drag across it to move the lamp." },
  { id: "frost", name: "Arion Frost", kind: "type", client: "Arixa", bg: "#a3101d", glow: "#d32a35", ink: "#fff4f3",
    text: "A white mechanical keyboard for Arixa. Type something, and it types with you.",
    touch: "A white mechanical keyboard for Arixa. Tap the keys and it types." },
  { id: "pen", name: "Rehab pen", kind: "explode", client: "Student project", bg: "#cfe5df", glow: "#f3faf7", ink: "#07302e",
    text: "A hand rehabilitation pen with a force sensor inside, and the board it traces. Scroll to take it apart.",
    note: "Academic prototype, not a medical device." },
  { id: "peg", name: "Pegboards", kind: "swap", client: "Meckeys", bg: "#f0d51a", glow: "#ffec6b", ink: "#17150a",
    text: "Desk pegboards for Meckeys. Pick a colour, drag to turn." },
  { id: "switch", name: "Switch School", kind: "press", client: "Meckeys", bg: "#0d3a2f", glow: "#1b6653", ink: "#eef7f2",
    text: "A Meckeys series about what happens under a keycap. Press and hold the switch." },
  { id: "keycaps", name: "Keycaps", kind: "drop", client: "Meckeys", bg: "#e7e6e2", glow: "#fbfbf9", ink: "#151515",
    text: "Openers for the Meckeys series What’s in the box. Scroll to drop the keys." },
];
