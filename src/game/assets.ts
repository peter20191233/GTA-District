import * as THREE from "three";

export interface DetailedCarAsset {
  kind: "civilian" | "police";
  template: THREE.Group;
  create: () => THREE.Group;
  dispose: () => void;
}

type DisposableGroup = THREE.Group & { dispose?: () => Promise<void> | void };

export async function loadDetailedCar(kind: "civilian" | "police"): Promise<DetailedCarAsset> {
  const url = new URL(`${import.meta.env.BASE_URL}assets/${kind}/asset.mjs`, window.location.href).href;
  const module = await import(/* @vite-ignore */ url) as { createAsset: (three: typeof THREE, options: object) => Promise<DisposableGroup> };
  const template = await module.createAsset(THREE, { states: "lazy", sharedResources: true });
  template.updateMatrixWorld(true);
  const front = findForward(template);
  const alignYaw = front ? Math.atan2(front.x, -front.z) : 0;
  template.traverse((object) => {
    if (object instanceof THREE.Mesh) {
      object.castShadow = false; object.receiveShadow = false;
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      for (const material of materials) {
        if (material instanceof THREE.MeshPhysicalMaterial) material.transmission = 0;
      }
    }
  });
  return {
    kind,
    template,
    create: () => {
      const wrapper = new THREE.Group(); wrapper.name = `${kind}-detail-placement`;
      const clone = template.clone(true);
      wrapper.add(clone); wrapper.rotation.y = alignYaw;
      return wrapper;
    },
    dispose: () => { void template.dispose?.(); },
  };
}

function findForward(root: THREE.Group): THREE.Vector3 | null {
  const frontNodes: THREE.Object3D[] = [], rearNodes: THREE.Object3D[] = [];
  root.traverse((o) => {
    const n = o.name.toLowerCase();
    if (/headlight|headlamp|grille|front bumper|integrated swept nose/.test(n)) frontNodes.push(o);
    if (/taillight|tail lamp|rear lamp|tail panel|rear bumper|trunk/.test(n)) rearNodes.push(o);
  });
  if (!frontNodes.length || !rearNodes.length) return null;
  const a = averagePosition(frontNodes), b = averagePosition(rearNodes), direction = a.sub(b);
  direction.y = 0;
  return direction.lengthSq() > 0.01 ? direction.normalize() : null;
}
function averagePosition(nodes: THREE.Object3D[]): THREE.Vector3 {
  const result = new THREE.Vector3(), p = new THREE.Vector3();
  for (const node of nodes) result.add(node.getWorldPosition(p));
  return result.multiplyScalar(1 / nodes.length);
}
