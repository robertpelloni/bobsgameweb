# bob's game (okgame) — User Manual

Welcome to the ultimate version of 'bob's game'. This manual covers the modern engine's new features and tools.

## 🎮 Basic Controls

| Action | Keyboard | Gamepad |
| :--- | :--- | :--- |
| Move | WASD / Arrows | Left Stick / D-Pad |
| Interact / Confirm | Space / E | A Button |
| Cancel / Back | Escape / Backspace | B Button |
| Sprint | Left Shift | R2 / RT |
| Inventory | I | Y Button |
| Quest Log | Q | X Button |
| Debug Console | ` (Tilde) | - |
| Toggle Visualizer | V (main menu) | - |
| Map Browser (in-game) | Esc > Map Browser | - |

## 🗺️ World Exploration — Map Browser

The real world is **280 maps** across a **726-door** connection graph. The Map Browser lets you explore and fast-travel to any of them from the pause menu.

**Open it:** press **Esc** (Pause) → **Map Browser**.

| Key | Action |
| :--- | :--- |
| **Type letters/numbers** | Filter maps by name (type-ahead search) |
| Backspace | Clear the filter / delete a character |
| ↑ / ↓ (or PgUp / PgDn) | Move selection (PgUp/PgDn scroll faster) |
| Enter | Fast-travel to the selected map (arrives at its door) |
| **Home** | Set the selected map as your **Start Map** (where new games begin) |
| **Space** | Toggle **Favorite** (★) — builds a personal shortlist |
| **Tab** | Cycle view: **All → Favorites → Recent** |
| Esc | Close the browser |

> **Note on keys:** letters and numbers are reserved for the search filter, so the
> map-browser actions use non-letter keys (Home, Space, Tab, Enter, arrows). Gamepad:
> D-Pad moves, **A** travels.

Each selected map shows a **preview** (size in tiles, indoor/outdoor, door count) and its **connections** — the outbound doors and the maps they lead to. **Click any connection row to jump straight there**, so you can hop door-to-door across the world graph.

- **Start Map** persists across sessions and applies to brand-new games (survives save expiry).
- **Favorites** and **Recents** persist too; Recents keeps your last 20 visited maps.

## 🌟 Modern Features

### AI NPC Chat
Engage in real-time conversations with inhabitants of the RPG world.
- Walk up to an NPC and press **E**.
- Select the **[AI] Chat** option when prompted.
- Type your message and hit Enter to receive a context-aware response from the AI.

### Audio Visualization
The game features advanced audio reactives and visualizers.
- **FFT Backgrounds**: The main menu reacts to the music's frequency spectrum. Toggle modes with the **V** key.
- **Full Visualizer**: Access the 'Audio Visualizer' from the main menu for a full-screen ProjectM/Milkdrop experience.
- **Reactive Lighting**: Ambient lights in the RPG world pulse subtly in sync with the background music's bass.

### High-Performance Graphics
- **WebGPU Acceleration**: If your hardware supports it, the engine uses WGSL Compute Shaders for massive particle effects. Toggle this in the **Options** menu.
- **HQ2X Upscaling**: Enable **HD Sprites** in Options to see character sprites upscaled with an edge-aware algorithm for a smoother look.

## 🛠️ Creator Tools

### Map Editor
Generate entire tilesets using text prompts.
- Go to the **AI GEN** tab in the Map Editor.
- Enter a prompt (e.g., "sci-fi metal floor") and click **Generate**.
- The engine auto-slices the result into 8x8 tiles for immediate use.

### World Editor
Create deep personas for your NPCs.
- Add an actor to the database.
- Click **Interactions** and choose **AI Generate Persona**.
- Describe the character's personality to auto-generate lines of dialogue and a behavior profile.

### Sprite Editor
Create and export pixel art.
- Use **HQ2X (H)** to export a high-quality upscaled version of your 16x16 creations.
