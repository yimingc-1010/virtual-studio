import * as THREE from "https://esm.sh/three@0.160.0";
import { OrbitControls } from "https://esm.sh/three@0.160.0/examples/jsm/controls/OrbitControls.js";
import { PLYLoader } from "https://esm.sh/three@0.160.0/examples/jsm/loaders/PLYLoader.js";

const viewerEl = document.getElementById("viewer");
const form = document.getElementById("upload-form");
const fileInput = document.getElementById("file");
const listEl = document.getElementById("file-list");
const statusEl = document.getElementById("status");
const resetCameraBtn = document.getElementById("reset-camera");
const refreshListBtn = document.getElementById("refresh-list");
const renderModeSelect = document.getElementById("render-mode");

const defaultCamera = {
  position: new THREE.Vector3(0, 1.5, 3),
  target: new THREE.Vector3(0, 1, 0)
};

const state = {
  fileUrl: null,
  fileName: null,
  mode: "gs",
  gsLib: null,
  gsViewer: null,
  pointsObject: null
};

const three = createThreeFallback(viewerEl);
setStatus("就緒，請先上傳 .splat 或 .ply 檔。");
loadFileList();

form.addEventListener("submit", handleUpload);
refreshListBtn.addEventListener("click", loadFileList);
resetCameraBtn.addEventListener("click", resetCamera);
renderModeSelect.addEventListener("change", async (e) => {
  state.mode = e.target.value;
  if (state.fileUrl) {
    await loadScene(state.fileUrl, state.fileName);
  }
});

async function handleUpload(event) {
  event.preventDefault();
  const file = fileInput.files?.[0];
  if (!file) return;

  try {
    const data = new FormData();
    data.append("file", file);
    setStatus(`上傳中：${file.name}`);

    const res = await fetch("/api/upload", { method: "POST", body: data });
    const json = await res.json();
    if (!res.ok) {
      setStatus(`上傳失敗：${json.error || "Unknown error"}`);
      return;
    }

    setStatus(`上傳完成：${json.file.originalName}`);
    fileInput.value = "";
    await loadFileList();
    await loadScene(json.file.url, json.file.name);
  } catch (error) {
    setStatus(`上傳失敗：${error.message}`);
  }
}

async function loadFileList() {
  listEl.innerHTML = "";
  let files = [];
  try {
    const res = await fetch("/api/files");
    const json = await res.json();
    files = json.files || [];
  } catch (error) {
    setStatus(`讀取檔案列表失敗：${error.message}`);
  }

  if (!files.length) {
    const row = document.createElement("li");
    row.textContent = "尚無檔案";
    listEl.appendChild(row);
    return;
  }

  for (const file of files) {
    const row = document.createElement("li");
    row.className = "file-row";

    const name = document.createElement("code");
    name.textContent = file.name;

    const loadBtn = document.createElement("button");
    loadBtn.textContent = "載入";
    loadBtn.addEventListener("click", () => loadScene(file.url, file.name));

    const deleteBtn = document.createElement("button");
    deleteBtn.textContent = "刪除";
    deleteBtn.addEventListener("click", async () => {
      try {
        const res = await fetch(`/api/files/${encodeURIComponent(file.name)}`, { method: "DELETE" });
        const out = await res.json();
        if (!res.ok) {
          setStatus(`刪除失敗：${out.error || "Unknown error"}`);
          return;
        }
        if (state.fileName === file.name) {
          await clearScene();
        }
        setStatus(`已刪除：${file.name}`);
        await loadFileList();
      } catch (error) {
        setStatus(`刪除失敗：${error.message}`);
      }
    });

    row.append(name, loadBtn, deleteBtn);
    listEl.appendChild(row);
  }
}

async function loadScene(url, fileName) {
  state.fileUrl = url;
  state.fileName = fileName;
  setStatus(`載入中：${fileName}`);
  await clearScene();
  const ext = fileName.toLowerCase().split(".").pop();

  try {
    if (state.mode === "gs" && ext === "splat") {
      await loadWithGaussianSplats(url);
      setStatus(`3DGS 載入完成：${fileName}`);
      return;
    }

    if (state.mode === "gs" && ext === "ply") {
      setStatus("偵測到 .ply，已自動使用 Points 模式載入並對焦。");
    }
    await loadWithPoints(url, fileName);
    setStatus(`Points 載入完成：${fileName}`);
  } catch (error) {
    setStatus(`載入失敗：${error.message}`);
  }
}

async function loadWithGaussianSplats(url) {
  if (!state.gsLib) {
    state.gsLib = await import(
      "https://esm.sh/@mkkellogg/gaussian-splats-3d@0.4.7?bundle"
    );
  }

  if (state.gsViewer) {
    state.gsViewer.stop();
    state.gsViewer.dispose();
    state.gsViewer = null;
  }

  three.hideCanvas();
  state.gsViewer = new state.gsLib.Viewer({
    rootElement: viewerEl,
    cameraUp: [0, 1, 0],
    initialCameraPosition: [defaultCamera.position.x, defaultCamera.position.y, defaultCamera.position.z],
    initialCameraLookAt: [defaultCamera.target.x, defaultCamera.target.y, defaultCamera.target.z],
    sharedMemoryForWorkers: false
  });

  await state.gsViewer.addSplatScene(url, {
    showLoadingUI: true
  });
  state.gsViewer.start();
}

async function loadWithPoints(url, fileName) {
  if (!fileName.toLowerCase().endsWith(".ply")) {
    throw new Error("Points 模式只支援 .ply；若是 .splat 請使用 3DGS 模式。");
  }

  three.showCanvas();
  const loader = new PLYLoader();
  const geometry = await loader.loadAsync(url);
  geometry.computeVertexNormals();

  const hasColor = !!geometry.getAttribute("color");
  const material = new THREE.PointsMaterial({
    size: 0.01,
    vertexColors: hasColor
  });

  const points = new THREE.Points(geometry, material);
  state.pointsObject = points;
  three.scene.add(points);
  three.fitObject(points);
}

async function clearScene() {
  if (state.gsViewer) {
    state.gsViewer.stop();
    state.gsViewer.dispose();
    state.gsViewer = null;
  }
  if (state.pointsObject) {
    three.scene.remove(state.pointsObject);
    state.pointsObject.geometry.dispose();
    state.pointsObject.material.dispose();
    state.pointsObject = null;
  }
  three.showCanvas();
}

function resetCamera() {
  if (state.mode === "gs" && state.gsViewer) {
    if (typeof state.gsViewer.setCameraPositionAndLookAt === "function") {
      state.gsViewer.setCameraPositionAndLookAt(
        [defaultCamera.position.x, defaultCamera.position.y, defaultCamera.position.z],
        [defaultCamera.target.x, defaultCamera.target.y, defaultCamera.target.z]
      );
    }
    return;
  }
  three.resetCamera();
}

function setStatus(message) {
  statusEl.textContent = message;
}

function createThreeFallback(container) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xe8eef9);

  const camera = new THREE.PerspectiveCamera(60, 1, 0.01, 1000);
  camera.position.copy(defaultCamera.position);

  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  container.appendChild(renderer.domElement);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.copy(defaultCamera.target);
  controls.update();

  const light = new THREE.HemisphereLight(0xffffff, 0x4b5d7d, 1.2);
  scene.add(light);

  const grid = new THREE.GridHelper(10, 10, 0xb7c6e4, 0xcfdaf0);
  scene.add(grid);

  function resize() {
    const { clientWidth, clientHeight } = container;
    camera.aspect = clientWidth / clientHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(clientWidth, clientHeight);
  }

  function loop() {
    controls.update();
    renderer.render(scene, camera);
    requestAnimationFrame(loop);
  }

  window.addEventListener("resize", resize);
  resize();
  loop();

  return {
    scene,
    fitObject(object) {
      const box = new THREE.Box3().setFromObject(object);
      if (box.isEmpty()) {
        this.resetCamera();
        return;
      }
      const center = box.getCenter(new THREE.Vector3());
      const size = box.getSize(new THREE.Vector3());
      const maxDim = Math.max(size.x, size.y, size.z, 0.01);
      const fov = (camera.fov * Math.PI) / 180;
      const fitDistance = (maxDim * 0.6) / Math.tan(fov / 2);
      const dir = new THREE.Vector3(1, 0.5, 1).normalize();
      const position = center.clone().add(dir.multiplyScalar(fitDistance));

      camera.position.copy(position);
      controls.target.copy(center);
      controls.update();
    },
    resetCamera() {
      camera.position.copy(defaultCamera.position);
      controls.target.copy(defaultCamera.target);
      controls.update();
    },
    showCanvas() {
      renderer.domElement.style.display = "block";
    },
    hideCanvas() {
      renderer.domElement.style.display = "none";
    }
  };
}
