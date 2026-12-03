// Compilazione anticipata degli shader. Atmosfere, anelli, corone e modelli restano nascosti finché non ci si
// avvicina: senza questo il loro shader si compilerebbe proprio in quel momento, con uno scatto poco prima
// dell'arrivo. Si rendono visibili solo per l'elenco dei materiali (nello stesso istante, senza disegnare).
import * as THREE from 'three';

export function warmShaders(renderer: THREE.WebGLRenderer, scene: THREE.Object3D, camera: THREE.Camera) {
  const hidden: THREE.Object3D[] = [];
  scene.traverse((o) => { if (!o.visible) { hidden.push(o); o.visible = true; } });
  try {
    // con KHR_parallel_shader_compile la compilazione continua in parallelo, senza fermare il disegno
    renderer.compileAsync(scene, camera).catch(() => { /* si compilerà al primo uso */ });
  } catch { /* idem */ } finally {
    for (const o of hidden) o.visible = false;
  }
}
