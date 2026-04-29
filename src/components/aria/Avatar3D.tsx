import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { Environment, OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { VRM, VRMLoaderPlugin, VRMUtils, VRMExpressionPresetName, VRMHumanBoneName } from "@pixiv/three-vrm";

export type AriaEmotion = "neutral" | "happy" | "sad" | "surprised" | "thinking" | "shy";
export type AriaGesture = "idle" | "wave" | "nod" | "shrug" | "point" | "hand_to_chest" | "thinking_pose";

interface AvatarProps {
  vrmUrl: string;
  emotion: AriaEmotion;
  gesture: AriaGesture;
  speaking: boolean;
  audioLevel: number; // 0..1, drives mouth open
  onLoad?: () => void;
  onError?: (msg: string) => void;
}

function VRMModel({ vrmUrl, emotion, gesture, speaking, audioLevel, onLoad, onError }: AvatarProps) {
  const [vrm, setVrm] = useState<VRM | null>(null);
  const groupRef = useRef<THREE.Group>(null);
  const blinkRef = useRef({ next: 2 + Math.random() * 3, t: 0, closing: false, openT: 0 });
  const gestureRef = useRef({ name: gesture, t: 0 });

  useEffect(() => {
    let disposed = false;
    const loader = new GLTFLoader();
    loader.register((parser) => new VRMLoaderPlugin(parser));
    loader.load(
      vrmUrl,
      (gltf) => {
        if (disposed) return;
        const vrmInstance = gltf.userData.vrm as VRM;
        VRMUtils.removeUnnecessaryVertices(gltf.scene);
        VRMUtils.combineSkeletons(gltf.scene);
        vrmInstance.scene.traverse((obj) => {
          obj.frustumCulled = false;
        });
        // Face the camera
        vrmInstance.scene.rotation.y = Math.PI;
        setVrm(vrmInstance);
        onLoad?.();
      },
      undefined,
      (err) => {
        console.error("VRM load error", err);
        onError?.("Couldn't load avatar. Drop a .vrm file at /public/avatar.vrm");
      },
    );
    return () => {
      disposed = true;
    };
  }, [vrmUrl, onLoad, onError]);

  useEffect(() => {
    gestureRef.current = { name: gesture, t: 0 };
  }, [gesture]);

  useFrame((_state, delta) => {
    if (!vrm) return;
    const t = performance.now() / 1000;

    // --- Expressions / emotion ---
    const em = vrm.expressionManager;
    if (em) {
      // Reset emotion expressions
      const emotions = ["happy", "sad", "angry", "surprised", "relaxed"];
      for (const e of emotions) {
        em.setValue(e, 0);
      }
      switch (emotion) {
        case "happy":
          em.setValue("happy", 0.85);
          break;
        case "sad":
          em.setValue("sad", 0.7);
          break;
        case "surprised":
          em.setValue("surprised", 0.9);
          break;
        case "shy":
          em.setValue("happy", 0.4);
          em.setValue("relaxed", 0.5);
          break;
        case "thinking":
          em.setValue("relaxed", 0.4);
          break;
      }

      // --- Lip sync via audio level ---
      const aa = speaking ? Math.min(1, audioLevel * 1.6) : 0;
      em.setValue("aa", aa);
      em.setValue("ih", aa * 0.3);
      em.setValue("oh", aa * 0.4);

      // --- Blinking ---
      const b = blinkRef.current;
      b.t += delta;
      if (!b.closing && b.t >= b.next) {
        b.closing = true;
        b.openT = 0;
      }
      if (b.closing) {
        b.openT += delta;
        const phase = b.openT / 0.15; // 150ms blink
        const blink = phase < 0.5 ? phase * 2 : Math.max(0, 1 - (phase - 0.5) * 2);
        em.setValue("blink", Math.min(1, blink));
        if (b.openT > 0.15) {
          b.closing = false;
          b.t = 0;
          b.next = 2 + Math.random() * 3;
          em.setValue("blink", 0);
        }
      }

      em.update();
    }

    // --- Idle breathing & sway ---
    const humanoid = vrm.humanoid;
    if (humanoid) {
      const chest = humanoid.getNormalizedBoneNode(VRMHumanBoneName.Chest) || humanoid.getNormalizedBoneNode(VRMHumanBoneName.UpperChest);
      const head = humanoid.getNormalizedBoneNode(VRMHumanBoneName.Head);
      const spine = humanoid.getNormalizedBoneNode(VRMHumanBoneName.Spine);
      const leftUpperArm = humanoid.getNormalizedBoneNode(VRMHumanBoneName.LeftUpperArm);
      const rightUpperArm = humanoid.getNormalizedBoneNode(VRMHumanBoneName.RightUpperArm);
      const leftLowerArm = humanoid.getNormalizedBoneNode(VRMHumanBoneName.LeftLowerArm);
      const rightLowerArm = humanoid.getNormalizedBoneNode(VRMHumanBoneName.RightLowerArm);
      const leftHand = humanoid.getNormalizedBoneNode(VRMHumanBoneName.LeftHand);

      const breath = Math.sin(t * 1.6) * 0.02;
      if (chest) chest.rotation.x = breath;
      if (spine) spine.rotation.y = Math.sin(t * 0.6) * 0.03;
      if (head) {
        head.rotation.y = Math.sin(t * 0.4) * 0.05;
        head.rotation.x = Math.sin(t * 0.7) * 0.02;
      }

      // Default arm rest pose (arms down at sides)
      const restArmZ = 1.25; // arms relaxed downward (VRM T-pose default)
      if (leftUpperArm) {
        leftUpperArm.rotation.z = restArmZ + Math.sin(t * 1.2) * 0.01;
        leftUpperArm.rotation.x = 0;
      }
      if (rightUpperArm) {
        rightUpperArm.rotation.z = -restArmZ + Math.sin(t * 1.1) * 0.01;
        rightUpperArm.rotation.x = 0;
      }
      if (leftLowerArm) leftLowerArm.rotation.y = 0;
      if (rightLowerArm) rightLowerArm.rotation.y = 0;

      // --- Gesture overrides ---
      const g = gestureRef.current;
      g.t += delta;
      const gp = Math.min(1, g.t / 1.5); // 1.5s anim

      switch (g.name) {
        case "wave": {
          if (rightUpperArm) {
            rightUpperArm.rotation.z = -0.5;
            rightUpperArm.rotation.x = -1.2;
          }
          if (rightLowerArm) {
            rightLowerArm.rotation.y = -1.0;
          }
          if (leftHand || rightUpperArm) {
            const wave = Math.sin(g.t * 8) * 0.4 * (1 - gp * 0.5);
            if (rightUpperArm) rightUpperArm.rotation.y = wave;
          }
          break;
        }
        case "nod": {
          if (head) head.rotation.x = Math.sin(g.t * 6) * 0.25 * (1 - gp);
          break;
        }
        case "shrug": {
          const lift = Math.sin(gp * Math.PI) * 0.3;
          if (leftUpperArm) leftUpperArm.rotation.z = restArmZ - lift;
          if (rightUpperArm) rightUpperArm.rotation.z = -restArmZ + lift;
          if (leftLowerArm) leftLowerArm.rotation.y = -0.4 * Math.sin(gp * Math.PI);
          if (rightLowerArm) rightLowerArm.rotation.y = 0.4 * Math.sin(gp * Math.PI);
          break;
        }
        case "point": {
          if (rightUpperArm) {
            rightUpperArm.rotation.z = -0.3;
            rightUpperArm.rotation.x = -1.0;
          }
          if (rightLowerArm) rightLowerArm.rotation.y = -0.3;
          break;
        }
        case "hand_to_chest": {
          if (rightUpperArm) {
            rightUpperArm.rotation.z = -0.6;
            rightUpperArm.rotation.x = -1.3;
            rightUpperArm.rotation.y = -0.8;
          }
          if (rightLowerArm) rightLowerArm.rotation.y = -1.6;
          break;
        }
        case "thinking_pose": {
          if (rightUpperArm) {
            rightUpperArm.rotation.z = -0.4;
            rightUpperArm.rotation.x = -1.4;
          }
          if (rightLowerArm) rightLowerArm.rotation.y = -2.0;
          if (head) head.rotation.z = 0.15;
          break;
        }
      }
    }

    vrm.update(delta);
  });

  if (!vrm) return null;
  return <primitive ref={groupRef} object={vrm.scene} position={[0, -1.35, 0]} />;
}

export default function Avatar3D(props: AvatarProps) {
  return (
    <Canvas
      camera={{ position: [0, 0.1, 1.6], fov: 28 }}
      gl={{ antialias: true, alpha: true }}
      style={{ width: "100%", height: "100%" }}
    >
      <ambientLight intensity={0.6} />
      <directionalLight position={[2, 3, 2]} intensity={1.1} color="#fff1e0" />
      <directionalLight position={[-2, 2, -1]} intensity={0.5} color="#c2d8ff" />
      <Suspense fallback={null}>
        <VRMModel {...props} />
        <Environment preset="apartment" />
      </Suspense>
      <OrbitControls
        enablePan={false}
        enableZoom={true}
        minDistance={0.8}
        maxDistance={3}
        target={[0, 0, 0]}
        minPolarAngle={Math.PI / 2.5}
        maxPolarAngle={Math.PI / 1.8}
      />
    </Canvas>
  );
}
