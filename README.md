# Doodle & Dragons - DnD Spellcaster

live version: https://doodle-and-dragons.vercel.app/

This is a pixel-art spellbook for Dungeon & Dragons, a cooperative fantasy TTRPG (TableTop Role-Playing Game) game where players team up and play as fantasy heroes going on quests to tell an ongoing story, built with p5.js. DnD has 12 core hero classes, and more than half of them are spellcasters who use magic in totally different way. This tool is specifically for spellcasters.

To cast a spell you do what a real caster does: draw a gesture (somatic - S), speak your incantation (verbal - V), and offer the right item (material - M). If everything is in place, the whole screen will show a unique spell animation.

Beyond casting, it is a small creative tool:
Players choose their own spellbook, draw their own multi-stroke symbols, write their own incantations, and share spellbooks as files.

> This tool was made for the Creative Tool assignment in Creative Computation course, Leiden University.

## Contents

1. [Users and user requirements](#1-users-and-user-requirements)
2. [What the tool does and how to use it](#2-what-the-tool-does-and-how-to-use-it)
3. [Technical requirements and decisions](#3-technical-requirements-and-decisions)
4. [The creative tool and examples](#4-the-creative-tool-and-examples)
5. [How the code works](#5-how-the-code-works)

## 1. Users and user requirements

### Who the tool is for

This tool is for DMs (Dungeon Masters) and players (more specifically spellcasters) who forgot spell components or just want to show fun effects when they cast a spell.

| User                                  | Context                                                        | What they need                                                         |
| ------------------------------------- | -------------------------------------------------------------- | ---------------------------------------------------------------------- |
| **New or low-level D&D player**       | At the table or at home, forgetting what a spell needs         | A quick list of spells, their components and their rules               |
| **Creative player or Dungeon Master** | Wants spellcasting to feel like a ritual and make it their own | Their own symbols, their own words, effects they can show to the table |
| **Casual visitor**                    | Curious, no D&D knowledge                                      | Something obvious to try, with instant visual reward                   |

## 2. What the tool does and how to use it

### What the tool does

- Lets you **choose which spells you know** (filtered by level), so the tome only shows what you need.
- Shows a **spell tome** grouped by spell level, with expandable official descriptions.
- Lets you **draw your own glyph** for any spell. It is saved in your browser storage and can be reset to the default.
- Lets you cast a spell using its three components:
  - **Somatic:** draw the spell's symbol on the sketchpad.
  - **Verbal:** type an incantation (any text works for now).
  - **Material:** tick the items you own, then click the item the spell needs.
- Keeps an **inventory** so you can see what you have, and which spells you can't cast yet.
- Plays a **full-screen animation** (a few seconds) unique to each spell, with your typed words appearing on screen.
  Current spells available (1st level): Detect Magic, Mage Armor, Magic Missile, Sleep, Thunderwave.

<img width="2979" height="1665" alt="image" src="https://github.com/user-attachments/assets/df7e91d4-e56f-402f-9692-ee294c11f69b" />

### How to use it

1. Open `index.html` in a laptop/desktop browser (double-click, or run `python3 -m http.server` in the folder and open `http://localhost:8000`) or just use live-server from your code editor. An internet connection is needed for p5.js.
2. **Choose your spells.** Press _Choose spells_, pick a level in the filter, tick spells, press _Done_.
3. **Click a spell** to select it. It expands to show the official description. Click again to collapse.
4. **Draw the glyph** in the sketchpad. A faint dotted hint shows the shape. Lift your pen between strokes if the symbol has several, then **pause about a second**. The _Somatic_ tag turns green when it is accepted.
5. **Type an incantation.** Any text works. The box suggests the spell's incantation. The _Verbal_ tag turns green.
6. **Offer a material** (if the spell needs one). Tick the items you own, then click the one the spell needs. The _Material_ tag turns green.
7. When every tag is green the **Cast** button turns gold. Press it (or Enter). Your words appear on screen during the animation.

### Personalization

You can personalize your own experience when using this tool.

- Draw my own glyph -> You an draw your symbol twice (any number of strokes). Saved if both drawings match.
- Reset glyph -> A default symbol is provided, so you can go back to the default symbol anytime.
- Save as my words -> Saves the text in the box as this spell's incantation words
- Reset words -> Back to the default incantation
- Export spellbook -> Download spellbook.json with your spells, (custom) glyphs and (custom) words
- Import spellbook -> Loads a spellbook.json and replaces your current spellbook.

## 3. Technical requirements and decisions

- Runs in a desktop or laptop browser. Mobile browser is untested
- p5.js is the only external library
- Pixel-art look
- Effects cover the whole screen while the drawing area stays a normal part of the page
- Gesture recognition works for several strokes and rough hand drawing
- Easy to extend: a new spell is data plus one animation function

## 4. The creative tool and examples

What a user can create is a personal spellbook, their own symbols with multi-stroke drawings, and their own incantations. User can create a shareable file for all of it. Spell effects stay fixed, but user decides how casting looks and feels to perform.

### Example spellbooks
<img width="2958" height="1660" alt="image" src="https://github.com/user-attachments/assets/b4bee7bb-6378-4418-88c8-ab841c9d114c" />
[User can pick their own spells]

<img width="2979" height="1660" alt="image" src="https://github.com/user-attachments/assets/329c1d1c-a106-491a-bd2c-fb39c389ec03" />
[Custom animation fills the screen on casting]



## 5. How the code works

### Files

| File            | Responsibility                                                                              |
| --------------- | ------------------------------------------------------------------------------------------- |
| `index.html`    | Page layout and pixel-style CSS                                                             |
| `spells.js`     | Data only: items, sprites, default glyphs, spell text, the spell list                       |
| `recognizer.js` | $P gesture recognizer, pure functions                                                       |
| `animations.js` | One function per spell effect, plus small drawing helpers                                   |
| `sketch.js`     | The p5 sketch and the interface: state, casting flow, spell picker, custom glyphs and words |
| `config.js`     | Tunable numbers for display, sketchpad, gesture recognizer, sprite and text, saved data and files, and names                                                                         |
| `examples/`     | Example spellbooks                                                                          |
