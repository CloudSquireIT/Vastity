# Skill del progetto

Skill di terze parti copiate qui dopo una revisione del contenuto (nessuno script viene eseguito automaticamente).
Claude Code le carica da sola in ogni sessione su questo repository.

| Skill | Fonte (commit) | Licenza |
|---|---|---|
| threejs-* (13 skill) | [CloudAI-X/threejs-skills](https://github.com/CloudAI-X/threejs-skills) @ 0e18186 | MIT |
| shader-art-coding | [gokayfem/shader-skills](https://github.com/gokayfem/shader-skills) @ 306ee6e | MIT |
| webgpu-threejs-tsl | [dgreenheck/webgpu-claude-skill](https://github.com/dgreenheck/webgpu-claude-skill) @ af2319b | MIT |
| particle-system, shader-glsl, webgl-scene-animation | [iart-ai/webgl-animation-skills](https://github.com/iart-ai/webgl-animation-skills) @ 0041933 | MIT |
| motion-dev-animations | [199-biotechnologies/motion-dev-animations-skill](https://github.com/199-biotechnologies/motion-dev-animations-skill) @ 3feedfb | MIT |
| frontend-design | [anthropics/claude-plugins-official](https://github.com/anthropics/claude-plugins-official) @ d7d3279 | vedi LICENSE.txt |
| craft-anything | [storytold/craft-anything](https://github.com/storytold/craft-anything) @ 6c7d1f0 (`crates/setup/src/skill.md`) | MIT OR Apache-2.0 |

Note:
- `webgl-scene-animation` è la skill `threejs-animation` di iart-ai, rinominata per non entrare in conflitto con quella di CloudAI-X.
- Gli script Python in `shader-art-coding/scripts` e `motion-dev-animations/scripts` servono solo a validare il codice e si eseguono a mano.
- `craft-anything` funziona solo se il server MCP `craft-anything-cli` è installato e registrato (vedi il README del repository di origine); senza, la skill si carica ma i suoi strumenti non sono disponibili.
- Per aggiornare una skill: riscaricare il repository di origine, rileggere le modifiche e sostituire la cartella.
