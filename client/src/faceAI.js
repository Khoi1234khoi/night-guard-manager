import * as faceapi from '@vladmandic/face-api';

let modelsLoaded = false;
let loadingPromise = null;

// Ngưỡng khoảng cách Euclidean chuẩn cho FaceNet 128-dim (<= 0.55 là cùng 1 người)
const MATCH_THRESHOLD = 0.55;

export async function loadFaceModels() {
  if (modelsLoaded) return true;
  if (loadingPromise) return loadingPromise;

  loadingPromise = (async () => {
    const modelUrl = '/models';
    await Promise.all([
      faceapi.nets.tinyFaceDetector.loadFromUri(modelUrl),
      faceapi.nets.faceLandmark68TinyNet.loadFromUri(modelUrl),
      faceapi.nets.faceRecognitionNet.loadFromUri(modelUrl)
    ]);
    modelsLoaded = true;
    return true;
  })().catch((err) => {
    loadingPromise = null;
    throw err;
  });

  return loadingPromise;
}

function loadImageFromSrc(src) {
  return new Promise((resolve, reject) => {
    const img = new window.Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Không thể tải ảnh để phân tích AI'));
    img.src = src;
  });
}

const detectorOptions = new faceapi.TinyFaceDetectorOptions({
  inputSize: 320,
  scoreThreshold: 0.4
});

export async function extractFaceDescriptor(imageSrc) {
  await loadFaceModels();
  const img = await loadImageFromSrc(imageSrc);
  const detection = await faceapi
    .detectSingleFace(img, detectorOptions)
    .withFaceLandmarks(true)
    .withFaceDescriptor();

  if (!detection) {
    return { detected: false, descriptor: null, score: 0 };
  }

  return {
    detected: true,
    descriptor: detection.descriptor,
    score: detection.detection.score
  };
}

export async function compareFacesWithAI(registeredPhotoSrc, livePhotoSrc) {
  await loadFaceModels();

  if (!registeredPhotoSrc) {
    return {
      ok: false,
      matched: false,
      refFaceDetected: false,
      liveFaceDetected: false,
      distance: 1,
      similarity: 0,
      reason: 'Học viên chưa nạp ảnh khuôn mặt mẫu trong hồ sơ! Vui lòng nạp ảnh mẫu trước khi điểm danh.'
    };
  }

  const [refResult, liveResult] = await Promise.all([
    extractFaceDescriptor(registeredPhotoSrc),
    extractFaceDescriptor(livePhotoSrc)
  ]);

  if (!refResult.detected) {
    return {
      ok: false,
      matched: false,
      refFaceDetected: false,
      liveFaceDetected: liveResult.detected,
      distance: 1,
      similarity: 0,
      reason: 'AI không nhận diện được khuôn mặt rõ nét trong ảnh hồ sơ mẫu. Vui lòng chụp lại ảnh hồ sơ rõ mặt!'
    };
  }

  if (!liveResult.detected) {
    return {
      ok: false,
      matched: false,
      refFaceDetected: true,
      liveFaceDetected: false,
      distance: 1,
      similarity: 0,
      reason: 'AI không phát hiện thấy khuôn mặt nào trước camera! Vui lòng đưa mặt rõ vào khung hình và thử lại.'
    };
  }

  const distance = faceapi.euclideanDistance(refResult.descriptor, liveResult.descriptor);
  const matched = distance <= MATCH_THRESHOLD;
  // Quy đổi khoảng cách sang % trực quan (distance 0.0 -> 99.9%, 0.35 -> 82.5%, 0.55 -> 72.5%, 0.8 -> 40%)
  const rawSim = distance <= MATCH_THRESHOLD
    ? 99.9 - (distance / MATCH_THRESHOLD) * 24.9
    : Math.max(5, 70 - (distance - MATCH_THRESHOLD) * 110);
  const similarity = Number(Math.max(0, Math.min(99.9, rawSim)).toFixed(1));

  return {
    ok: true,
    matched,
    refFaceDetected: true,
    liveFaceDetected: true,
    distance: Number(distance.toFixed(4)),
    similarity,
    reason: matched
      ? `AI xác nhận khớp khuôn mặt thật (${similarity}% • độ lệch ${distance.toFixed(2)})`
      : `Cảnh báo: Khuôn mặt không trùng khớp với ảnh hồ sơ (${similarity}% • độ lệch ${distance.toFixed(2)})`
  };
}
