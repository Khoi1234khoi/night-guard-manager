import React, { useState, useEffect, useRef } from 'react';
import {
  Users, Calendar, CheckSquare, ArrowLeftRight, FileSpreadsheet,
  Plus, Trash2, Edit3, CheckCircle, Clock, MapPin,
  AlertCircle, ShieldCheck, RefreshCw, Camera, Video, AlertTriangle, ShieldAlert,
  Upload, Sparkles, UserCheck, Eye, Radio, Maximize2, UserPlus, ScanFace, Image,
  GraduationCap, Layers, Filter, FileText, LogIn, LogOut, Key, User, Globe, SwitchCamera, Database, Download
} from 'lucide-react';
import { loadFaceModels, extractFaceDescriptor, compareFacesWithAI } from './faceAI';

const API_BASE = import.meta.env.VITE_API_BASE || '/api';

export default function App() {
  // Quản lý đăng nhập
  const [currentUser, setCurrentUser] = useState(() => {
    const saved = localStorage.getItem('night_guard_user');
    return saved ? JSON.parse(saved) : null;
  });
  const [loginUsername, setLoginUsername] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [loginLoading, setLoginLoading] = useState(false);

  // Dữ liệu chung
  const [currentTab, setCurrentTab] = useState('schedules');
  const [students, setStudents] = useState([]);
  const [classes, setClasses] = useState([]);
  const [shifts, setShifts] = useState([]);
  const [posts, setPosts] = useState([]);
  const [schedules, setSchedules] = useState([]);
  const [mySchedules, setMySchedules] = useState([]);
  const [swapRequests, setSwapRequests] = useState([]);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(false);
  const [selectedDate, setSelectedDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [filterClass, setFilterClass] = useState('ALL');

  // Modal Xếp lịch tự động theo lớp
  const [showAutoModal, setShowAutoModal] = useState(false);
  const [autoStartDate, setAutoStartDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [autoEndDate, setAutoEndDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 6);
    return d.toISOString().split('T')[0];
  });
  const [autoOverwrite, setAutoOverwrite] = useState(false);
  const [selectedClassesForAuto, setSelectedClassesForAuto] = useState([]);

  // Modal Thêm học viên đơn lẻ
  const [showStudentModal, setShowStudentModal] = useState(false);
  const [editingStudent, setEditingStudent] = useState(null);
  const [studentForm, setStudentForm] = useState({
    student_code: '', full_name: '', unit: '', phone: '', room: '', exempt_status: 'ACTIVE', notes: '', avatar_url: ''
  });

  // Modal Nhập nhanh cả lớp
  const [showBatchAddModal, setShowBatchAddModal] = useState(false);
  const [batchClassName, setBatchClassName] = useState('');
  const [batchNamesText, setBatchNamesText] = useState('');
  const [batchLoading, setBatchLoading] = useState(false);

  // Modal Đăng ký ảnh khuôn mặt mẫu
  const [showRegisterFaceModal, setShowRegisterFaceModal] = useState(false);
  const [selectedStudentForFace, setSelectedStudentForFace] = useState(null);
  const [previewRegisteredFace, setPreviewRegisteredFace] = useState(null);

  // Modal Đổi ca
  const [showSwapModal, setShowSwapModal] = useState(false);
  const [selectedScheduleForSwap, setSelectedScheduleForSwap] = useState(null);
  const [targetStudentId, setTargetStudentId] = useState('');
  const [swapReason, setSwapReason] = useState('');

  // Quét mặt lúc vào ca
  const [showScanModal, setShowScanModal] = useState(false);
  const [activeScheduleForScan, setActiveScheduleForScan] = useState(null);
  const [scannedFacePhoto, setScannedFacePhoto] = useState(null);
  const [isMatchingFace, setIsMatchingFace] = useState(false);
  const [aiStatusText, setAiStatusText] = useState('');
  const [matchResult, setMatchResult] = useState(null);
  const scanVideoRef = useRef(null);
  const scanCanvasRef = useRef(null);
  const [scanStream, setScanStream] = useState(null);

  // Sự cố khẩn cấp, Bàn giao ca & Báo cáo tổng kết đêm trực A4
  const [openIncidents, setOpenIncidents] = useState([]);
  const [showIncidentModal, setShowIncidentModal] = useState(false);
  const [incidentPostId, setIncidentPostId] = useState(1);
  const [incidentScheduleId, setIncidentScheduleId] = useState(null);
  const [incidentSeverity, setIncidentSeverity] = useState('HIGH');
  const [incidentDesc, setIncidentDesc] = useState('');
  const [showHandoverModal, setShowHandoverModal] = useState(false);
  const [handoverSchedule, setHandoverSchedule] = useState(null);
  const [handoverNote, setHandoverNote] = useState('Tình hình vọng gác bình thường, không có sự cố.');
  const [showNightReportModal, setShowNightReportModal] = useState(false);
  const [reportDate, setReportDate] = useState(new Date().toISOString().split('T')[0]);
  const [nightReportData, setNightReportData] = useState(null);
  const [loadingReport, setLoadingReport] = useState(false);

  // Camera trực tiếp 24/24 tại vọng & Kho bằng chứng hậu kiểm
  const [selectedLiveCamera, setSelectedLiveCamera] = useState(null);
  const [liveFeeds, setLiveFeeds] = useState({});
  const [liveFeedMeta, setLiveFeedMeta] = useState({});
  const [evidenceLogs, setEvidenceLogs] = useState([]);
  const [evidencePostFilter, setEvidencePostFilter] = useState('ALL');
  const [selectedEvidence, setSelectedEvidence] = useState(null);
  const [alertSoundEnabled, setAlertSoundEnabled] = useState(true);
  const lastBeepRef = useRef(0);
  const [autoScanCountdown, setAutoScanCountdown] = useState(null);
  const [isAutoScanning, setIsAutoScanning] = useState(false);
  const [broadcastingPostId, setBroadcastingPostId] = useState(null);
  const [broadcastStream, setBroadcastStream] = useState(null);
  const [broadcastError, setBroadcastError] = useState('');
  const [quickSelectPostId, setQuickSelectPostId] = useState(1);
  const [cameraFacingMode, setCameraFacingMode] = useState('user');
  const broadcastVideoRef = useRef(null);
  const broadcastCanvasRef = useRef(null);
  const broadcastIntervalRef = useRef(null);
  const modalLiveVideoRef = useRef(null);
  const liveVideoRef = useRef(null);
  const [liveStreamTrack, setLiveStreamTrack] = useState(null);

  const isHttps = window.location.protocol === 'https:';
  const isHttpLan = window.location.protocol === 'http:' && window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1';

  // Phân quyền camera: Trực ban (ADMIN) chỉ xem & lưu bằng chứng;
  // Học viên CHỈ được mở cam tại đúng 1 vọng của ca trực hiện tại (ưu tiên ca đã CHECKED_IN, sau đó đến ca sắp tới trong ngày hôm nay)
  const isAdmin = currentUser?.role === 'ADMIN';
  const myActiveSchedule = (() => {
    if (isAdmin || !currentUser?.student_id) return null;
    const todayStr = new Date().toISOString().split('T')[0];
    const allMine = [
      ...schedules.filter(s => s.student_id === currentUser.student_id),
      ...mySchedules.filter(s => s.student_id === currentUser.student_id)
    ];
    // Ưu tiên 1: Ca đang CHECKED_IN
    const checkedIn = allMine.find(s => s.status === 'CHECKED_IN');
    if (checkedIn) return checkedIn;
    // Ưu tiên 2: Ca sớm nhất của ngày hôm nay chưa COMPLETED
    const todayPending = allMine
      .filter(s => s.date === todayStr && s.status !== 'COMPLETED')
      .sort((a, b) => (a.order_index || 0) - (b.order_index || 0))[0];
    if (todayPending) return todayPending;
    return null;
  })();
  const myAllowedPostIds = myActiveSchedule ? [Number(myActiveSchedule.post_id)] : [];
  const canControlPostCamera = (postId) => !isAdmin && myAllowedPostIds.includes(Number(postId));

  useEffect(() => {
    if (!isAdmin && myAllowedPostIds.length > 0 && !myAllowedPostIds.includes(Number(quickSelectPostId))) {
      setQuickSelectPostId(myAllowedPostIds[0]);
    }
  }, [isAdmin, mySchedules, schedules, currentUser]);

  // Bật camera giám sát tại vọng và phát trực tiếp 24/24 lên hệ thống
  const startBroadcastForPost = async (postId, facingModeOverride) => {
    if (!canControlPostCamera(postId)) {
      const msg = 'Bạn chỉ được phép mở camera tại vọng gác được phân công của mình!';
      setBroadcastError(msg);
      alert(msg);
      return;
    }
    const targetFacing = facingModeOverride || cameraFacingMode;
    setBroadcastError('');
    // Dừng luồng cũ nếu đang chạy
    if (broadcastIntervalRef.current) {
      clearInterval(broadcastIntervalRef.current);
      broadcastIntervalRef.current = null;
    }
    if (broadcastStream) {
      broadcastStream.getTracks().forEach(t => t.stop());
    }

    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        if (isHttpLan) {
          const httpsUrl = 'https://' + window.location.hostname + ':5443' + window.location.pathname;
          if (window.confirm('Để bật Camera qua địa chỉ IP, cần chuyển sang kết nối bảo mật HTTPS (' + httpsUrl + '). Chuyển ngay?')) {
            window.location.href = httpsUrl;
            return;
          }
          throw new Error('Trình duyệt chặn camera qua HTTP IP. Hãy truy cập qua https://' + window.location.hostname + ':5443 để bật Camera!');
        }
        throw new Error('Trình duyệt không hỗ trợ hoặc chưa cấp quyền Camera. Vui lòng kiểm tra quyền truy cập Camera!');
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 640 }, height: { ideal: 360 }, facingMode: { ideal: targetFacing } },
        audio: false
      });
      setBroadcastStream(stream);
      setBroadcastingPostId(postId);

      if (broadcastVideoRef.current) {
        broadcastVideoRef.current.srcObject = stream;
        broadcastVideoRef.current.play().catch(() => {});
      }

      // Gửi khung hình trực tiếp liên tục mỗi 1 giây lên server để quản trị xem 24/24
      broadcastIntervalRef.current = setInterval(async () => {
        if (!broadcastVideoRef.current || !broadcastCanvasRef.current) return;
        const video = broadcastVideoRef.current;
        if (video.readyState < 2) return;
        const canvas = broadcastCanvasRef.current;
        canvas.width = 480;
        canvas.height = 270;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

        // Đóng dấu thời gian thực lên góc video
        ctx.fillStyle = 'rgba(0,0,0,0.6)';
        ctx.fillRect(8, 240, 230, 22);
        ctx.fillStyle = '#34d399';
        ctx.font = 'bold 12px monospace';
        ctx.fillText('LIVE 24/7 • ' + new Date().toLocaleTimeString('vi-VN'), 14, 255);

        const frame = canvas.toDataURL('image/jpeg', 0.55);
        try {
          const streamRes = await fetch(`${API_BASE}/camera/stream/${postId}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              frame,
              detected_name: currentUser?.full_name || 'Camera Vọng Gác',
              student_code: currentUser?.student_code || '',
              student_id: currentUser?.student_id || null,
              role: currentUser?.role || 'STUDENT'
            })
          });
          if (streamRes.status === 403) {
            const errData = await streamRes.json().catch(() => ({}));
            stopBroadcast();
            setBroadcastError(errData.error || 'Bạn không có quyền mở camera tại vọng này!');
          }
        } catch (err) {}
      }, 1000);
    } catch (err) {
      setBroadcastError(err.message || 'Không thể mở camera thiết bị. Vui lòng cấp quyền Camera cho trình duyệt!');
      alert('Không thể mở camera thiết bị: ' + (err.message || 'Vui lòng cấp quyền Camera cho trình duyệt!'));
    }
  };

  const toggleCameraFacingMode = () => {
    const nextMode = cameraFacingMode === 'user' ? 'environment' : 'user';
    setCameraFacingMode(nextMode);
    if (broadcastingPostId) {
      startBroadcastForPost(broadcastingPostId, nextMode);
    }
  };

  const stopBroadcast = () => {
    const prevPostId = broadcastingPostId;
    if (broadcastIntervalRef.current) {
      clearInterval(broadcastIntervalRef.current);
      broadcastIntervalRef.current = null;
    }
    if (broadcastStream) {
      broadcastStream.getTracks().forEach(t => t.stop());
      setBroadcastStream(null);
    }
    setBroadcastingPostId(null);
    if (prevPostId) {
      fetch(`${API_BASE}/camera/stop/${prevPostId}`, { method: 'POST' }).catch(() => {});
    }
  };

  useEffect(() => {
    if (broadcastVideoRef.current && broadcastStream) {
      broadcastVideoRef.current.srcObject = broadcastStream;
      broadcastVideoRef.current.play().catch(() => {});
    }
  }, [broadcastStream, broadcastingPostId]);

  useEffect(() => {
    if (modalLiveVideoRef.current && broadcastStream && selectedLiveCamera && broadcastingPostId === selectedLiveCamera.id) {
      modalLiveVideoRef.current.srcObject = broadcastStream;
      modalLiveVideoRef.current.play().catch(() => {});
    }
  }, [selectedLiveCamera, broadcastStream, broadcastingPostId]);

  useEffect(() => {
    fetchInitialData();
  }, []);

  const playAlertBeep = () => {
    const now = Date.now();
    if (!alertSoundEnabled || now - lastBeepRef.current < 8000) return;
    lastBeepRef.current = now;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = 880;
      gain.gain.value = 0.08;
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.25);
    } catch (e) {}
  };

  const fetchOpenIncidents = async () => {
    try {
      const res = await fetch(`${API_BASE}/incidents?status=OPEN`);
      if (res.ok) {
        const data = await res.json();
        setOpenIncidents(data);
        if (data.length > 0 && currentUser?.role === 'ADMIN') {
          playAlertBeep();
        }
      }
    } catch (e) {}
  };

  const submitIncidentReport = async (e) => {
    e.preventDefault();
    if (!incidentDesc.trim()) return alert('Vui lòng nhập nội dung sự cố!');
    try {
      const res = await fetch(`${API_BASE}/incidents`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          post_id: incidentPostId,
          schedule_id: incidentScheduleId,
          student_id: currentUser?.student_id || null,
          reporter_name: `${currentUser?.full_name || 'Học viên'} (${currentUser?.student_code || ''})`,
          severity: incidentSeverity,
          description: incidentDesc.trim()
        })
      });
      const data = await res.json();
      if (!res.ok) return alert(data.error || 'Lỗi gửi báo động!');
      alert(data.message);
      setShowIncidentModal(false);
      setIncidentDesc('');
      fetchOpenIncidents();
    } catch (err) {
      alert('Lỗi kết nối khi gửi báo động sự cố!');
    }
  };

  const resolveIncident = async (id) => {
    try {
      const res = await fetch(`${API_BASE}/incidents/${id}/resolve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ resolved_by: currentUser?.full_name || 'Trực Ban Đơn Vị' })
      });
      if (res.ok) {
        fetchOpenIncidents();
      }
    } catch (e) {}
  };

  const submitHandover = async (e) => {
    e.preventDefault();
    if (!handoverSchedule) return;
    try {
      const res = await fetch(`${API_BASE}/schedules/${handoverSchedule.id}/handover`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ handover_note: handoverNote })
      });
      const data = await res.json();
      if (!res.ok) return alert(data.error || 'Lỗi bàn giao ca!');
      alert(data.message);
      // Nếu đang phát camera ở vọng này thì tự động tắt khi kết thúc ca
      if (broadcastingPostId === handoverSchedule.post_id) {
        stopBroadcast();
      }
      setShowHandoverModal(false);
      setHandoverSchedule(null);
      fetchSchedules();
      if (currentUser?.student_id) fetchMySchedules(currentUser.student_id);
    } catch (err) {
      alert('Lỗi kết nối khi bàn giao ca!');
    }
  };

  const openNightReport = async (dateVal = reportDate) => {
    setLoadingReport(true);
    setShowNightReportModal(true);
    try {
      const res = await fetch(`${API_BASE}/reports/night-summary?date=${dateVal}`);
      if (res.ok) {
        setNightReportData(await res.json());
      }
    } catch (e) {
      alert('Không thể tải báo cáo đêm trực!');
    } finally {
      setLoadingReport(false);
    }
  };

  const fetchEvidenceLogs = async (postFilter = evidencePostFilter) => {
    try {
      const q = postFilter && postFilter !== 'ALL' ? `?post_id=${postFilter}&limit=60` : '?limit=60';
      const res = await fetch(`${API_BASE}/camera/evidence${q}`);
      if (res.ok) {
        setEvidenceLogs(await res.json());
      }
    } catch (e) {}
  };

  const captureEvidenceNow = async (post) => {
    try {
      const res = await fetch(`${API_BASE}/camera/evidence/capture`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          post_id: post.id,
          captured_by: currentUser?.full_name || 'Trực ban'
        })
      });
      const data = await res.json();
      if (!res.ok) return alert(data.error || 'Không thể lưu bằng chứng!');
      alert(`Đã lưu ảnh bằng chứng tại ${post.name}!`);
      fetchEvidenceLogs();
    } catch (e) {
      alert('Lỗi khi lưu bằng chứng!');
    }
  };

  const fetchLiveFeeds = async () => {
    try {
      const res = await fetch(`${API_BASE}/camera/live-feeds`);
      if (res.ok) {
        const data = await res.json();
        const map = {};
        const meta = {};
        let hasSignalAlert = false;
        data.forEach(item => {
          map[item.postId] = item.stream;
          meta[item.postId] = {
            lastSeenSec: item.lastSeenSec,
            isDutyActive: item.isDutyActive,
            signalLost: item.signalLost,
            postName: item.postName
          };
          if (item.signalLost) hasSignalAlert = true;
        });
        setLiveFeeds(map);
        setLiveFeedMeta(meta);
        if (hasSignalAlert && currentUser?.role === 'ADMIN') {
          playAlertBeep();
        }
      }
    } catch (e) {}
  };

  useEffect(() => {
    fetchLiveFeeds();
    fetchOpenIncidents();
    const interval = setInterval(() => {
      fetchLiveFeeds();
      fetchOpenIncidents();
    }, 3000);
    return () => clearInterval(interval);
  }, [currentUser]);


  useEffect(() => {
    if (currentUser) {
      if (currentTab === 'schedules' || currentTab === 'live-camera') {
        fetchSchedules();
        if (currentUser.role === 'STUDENT' && currentUser.student_id) {
          fetchMySchedules(currentUser.student_id);
        }
      }
      if (currentTab === 'live-camera') {
        fetchEvidenceLogs(evidencePostFilter);
      }
      if (currentTab === 'students') {
        fetchStudents();
        fetchClasses();
      }
      if (currentTab === 'swap') fetchSwapRequests();
      if (currentTab === 'stats') fetchStats();
    }
  }, [currentTab, selectedDate, filterClass, currentUser]);

  const fetchInitialData = async () => {
    try {
      const [resShifts, resPosts, resClasses] = await Promise.all([
        fetch(`${API_BASE}/shifts`).then(r => r.json()),
        fetch(`${API_BASE}/posts`).then(r => r.json()),
        fetch(`${API_BASE}/classes`).then(r => r.json())
      ]);
      setShifts(resShifts);
      setPosts(resPosts);
      setClasses(resClasses);
      setSelectedClassesForAuto(resClasses.map(c => c.unit));
      fetchSchedules();
      fetchStudents();
    } catch (e) {}
  };

  const fetchStudents = async () => {
    try {
      const url = filterClass !== 'ALL' ? `${API_BASE}/students?unit=${encodeURIComponent(filterClass)}` : `${API_BASE}/students`;
      const res = await fetch(url);
      setStudents(await res.json());
    } catch (e) {}
  };

  const fetchClasses = async () => {
    try {
      const res = await fetch(`${API_BASE}/classes`);
      setClasses(await res.json());
    } catch (e) {}
  };

  const fetchSchedules = async () => {
    try {
      setLoading(true);
      const res = await fetch(`${API_BASE}/schedules?date=${selectedDate}`);
      setSchedules(await res.json());
    } catch (e) {} finally {
      setLoading(false);
    }
  };

  const fetchMySchedules = async (studentId) => {
    try {
      const res = await fetch(`${API_BASE}/my-schedules/${studentId}`);
      setMySchedules(await res.json());
    } catch (e) {}
  };

  const fetchSwapRequests = async () => {
    try {
      const res = await fetch(`${API_BASE}/swap-requests`);
      setSwapRequests(await res.json());
    } catch (e) {}
  };

  const fetchStats = async () => {
    try {
      const res = await fetch(`${API_BASE}/stats`);
      setStats(await res.json());
    } catch (e) {}
  };

  // Đăng nhập
  const handleLogin = async (e) => {
    e.preventDefault();
    setLoginError('');
    setLoginLoading(true);
    try {
      const res = await fetch(`${API_BASE}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: loginUsername,
          password: loginPassword || '123456'
        })
      });
      const data = await res.json();
      setLoginLoading(false);
      if (!res.ok) throw new Error(data.error);

      setCurrentUser(data.user);
      localStorage.setItem('night_guard_user', JSON.stringify(data.user));
    } catch (err) {
      setLoginLoading(false);
      setLoginError(err.message);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('night_guard_user');
    setCurrentUser(null);
  };

  // Xếp lịch theo lớp
  const handleAutoGenerate = async () => {
    try {
      setLoading(true);
      const res = await fetch(`${API_BASE}/schedules/auto-generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          start_date: autoStartDate,
          end_date: autoEndDate,
          overwrite: autoOverwrite,
          selected_classes: selectedClassesForAuto
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      alert(data.message);
      setShowAutoModal(false);
      fetchSchedules();
    } catch (e) {
      alert('Lỗi: ' + e.message);
    } finally {
      setLoading(false);
    }
  };

  // Đăng ký ảnh hồ sơ
  const openRegisterFaceModal = (student) => {
    setSelectedStudentForFace(student);
    setPreviewRegisteredFace(student.avatar_url || null);
    setShowRegisterFaceModal(true);
  };

  const saveStudentRegisteredFace = async () => {
    if (!previewRegisteredFace) return alert('Vui lòng chọn ảnh trước!');
    try {
      setLoading(true);
      // Dùng AI kiểm tra ảnh hồ sơ có khuôn mặt rõ nét không trước khi lưu
      const aiCheck = await extractFaceDescriptor(previewRegisteredFace);
      if (!aiCheck.detected) {
        alert('AI không phát hiện được khuôn mặt rõ nét trong ảnh này! Vui lòng chọn hoặc chụp lại ảnh chân dung rõ mặt.');
        return;
      }

      const res = await fetch(`${API_BASE}/students/${selectedStudentForFace.id}/register-face`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ avatar_url: previewRegisteredFace })
      });
      if (res.ok) {
        alert(`AI đã xác nhận khuôn mặt hợp lệ và lưu ảnh mẫu của học viên ${selectedStudentForFace.full_name}!`);
        setShowRegisterFaceModal(false);
        fetchStudents();
        fetchSchedules();
      }
    } catch (e) {
      alert('Lỗi khi AI phân tích hoặc lưu ảnh: ' + (e.message || 'Vui lòng thử lại'));
    } finally {
      setLoading(false);
    }
  };

    // Quét mặt tại vọng bằng AI nhận diện khuôn mặt thật - Tự động đếm ngược 3s
  const openScanFaceModal = async (schedule) => {
    if (currentUser?.role === 'ADMIN') {
      alert('Tài khoản Trực ban chỉ xem camera giám sát, không quét mặt vào ca thay học viên!');
      return;
    }
    if (currentUser?.role === 'STUDENT' && schedule.student_id !== currentUser.student_id) {
      alert('Bạn chỉ được phép quét mặt và mở camera tại vọng gác của chính mình!');
      return;
    }
    setActiveScheduleForScan(schedule);
    setScannedFacePhoto(null);
    setMatchResult(null);
    setAiStatusText('Đang khởi động mô hình AI nhận diện khuôn mặt...');
    setShowScanModal(true);
    setAutoScanCountdown(3);
    setIsAutoScanning(true);

    // Tải trước mô hình AI song song với mở camera
    loadFaceModels()
      .then(() => setAiStatusText('AI FaceNet 128-D đã sẵn sàng'))
      .catch(() => setAiStatusText('Lỗi tải mô hình AI'));

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user' }
      });
      setScanStream(stream);
      if (scanVideoRef.current) {
        scanVideoRef.current.srcObject = stream;
      }
    } catch (err) {
      setIsAutoScanning(false);
      setAutoScanCountdown(null);
      setMatchResult({
        matched: false,
        similarity: '0%',
        message: 'Không thể mở Camera thiết bị để quét mặt! Vui lòng cấp quyền Camera trên trình duyệt.'
      });
    }
  };

  // Tự động đếm ngược quét và đối chiếu khuôn mặt thật bằng AI
  useEffect(() => {
    let timer;
    if (showScanModal && isAutoScanning && autoScanCountdown !== null) {
      if (autoScanCountdown > 0) {
        timer = setTimeout(() => {
          setAutoScanCountdown(prev => (prev !== null && prev > 0 ? prev - 1 : 0));
        }, 1000);
      } else if (autoScanCountdown === 0) {
        handleAutoCaptureAndVerify();
      }
    }
    return () => clearTimeout(timer);
  }, [showScanModal, isAutoScanning, autoScanCountdown]);

  const handleAutoCaptureAndVerify = async () => {
    setIsAutoScanning(false);
    setAutoScanCountdown(null);

    if (!scanVideoRef.current || !scanCanvasRef.current || !scanStream) {
      setMatchResult({
        matched: false,
        similarity: '0%',
        message: 'Camera chưa sẵn sàng! Vui lòng cấp quyền Camera để AI quét khuôn mặt thật.'
      });
      return;
    }

    const video = scanVideoRef.current;
    const canvas = scanCanvasRef.current;
    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const capturedPhoto = canvas.toDataURL('image/jpeg', 0.85);

    setScannedFacePhoto(capturedPhoto);
    await executeFaceVerification(capturedPhoto, false);
  };

  const executeFaceVerification = async (photoData, forceFail = false) => {
    if (!photoData || !activeScheduleForScan) return;
    setIsMatchingFace(true);
    setMatchResult(null);
    setAiStatusText('AI đang phân tích & trích xuất đặc trưng khuôn mặt...');

    try {
      let aiResult;
      if (forceFail) {
        aiResult = {
          ok: true,
          matched: false,
          liveFaceDetected: true,
          distance: 0.82,
          similarity: 34.5,
          reason: 'Giả lập báo động: Khuôn mặt không khớp hồ sơ (34.5%)'
        };
      } else {
        aiResult = await compareFacesWithAI(activeScheduleForScan.avatar_url, photoData);
      }

      setAiStatusText('Đang lưu kết quả xác thực AI lên máy chủ...');

      const res = await fetch(`${API_BASE}/schedules/${activeScheduleForScan.id}/face-match-verification`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          live_photo: photoData,
          force_fail: forceFail,
          ai_matched: aiResult.matched,
          ai_similarity: aiResult.similarity,
          ai_distance: aiResult.distance,
          ai_reason: aiResult.reason,
          live_face_detected: aiResult.liveFaceDetected
        })
      });
      const data = await res.json();
      setIsMatchingFace(false);
      setAiStatusText('');
      setMatchResult(data);

      if (data.matched) {
        const matchedPostId = activeScheduleForScan.post_id;
        fetchLiveFeeds();
        setTimeout(() => {
          closeScanFaceModal();
          // Tự động mở camera giám sát 24/24 tại vọng ngay sau khi vào ca
          startBroadcastForPost(matchedPostId);
          fetchSchedules();
          if (currentUser && currentUser.student_id) {
            fetchMySchedules(currentUser.student_id);
          }
        }, 1600);
      }
    } catch (e) {
      setIsMatchingFace(false);
      setAiStatusText('');
      setMatchResult({
        matched: false,
        similarity: '0%',
        message: 'Lỗi khi AI phân tích khuôn mặt: ' + (e.message || 'Vui lòng thử lại')
      });
    }
  };

  const closeScanFaceModal = () => {
    if (scanStream) {
      scanStream.getTracks().forEach(t => t.stop());
      setScanStream(null);
    }
    setShowScanModal(false);
    setActiveScheduleForScan(null);
    setScannedFacePhoto(null);
    setMatchResult(null);
  };

  const captureLiveAtPost = () => {
    if (scanVideoRef.current && scanCanvasRef.current) {
      const video = scanVideoRef.current;
      const canvas = scanCanvasRef.current;
      canvas.width = video.videoWidth || 640;
      canvas.height = video.videoHeight || 480;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      setScannedFacePhoto(canvas.toDataURL('image/jpeg'));
    } else {
      const canvas = document.createElement('canvas');
      canvas.width = 640;
      canvas.height = 480;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#090d16';
      ctx.fillRect(0, 0, 640, 480);
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 3;
      ctx.strokeRect(180, 80, 280, 300);
      ctx.beginPath();
      ctx.arc(320, 200, 55, 0, Math.PI * 2);
      ctx.fillStyle = '#38bdf8';
      ctx.fill();
      ctx.fillRect(250, 270, 140, 100);
      ctx.fillStyle = '#ffffff';
      ctx.font = '14px monospace';
      ctx.fillText(`CAM QUÉT VỌNG: ${activeScheduleForScan?.post_name}`, 20, 430);
      ctx.fillText(`HỌC VIÊN: ${activeScheduleForScan?.full_name}`, 20, 455);
      setScannedFacePhoto(canvas.toDataURL('image/jpeg'));
    }
  };

  const triggerFaceMatch = async (forceFail = false) => {
    if (!scannedFacePhoto) return alert('Vui lòng quét ảnh khuôn mặt trước!');
    setIsMatchingFace(true);
    setMatchResult(null);

    try {
      const res = await fetch(`${API_BASE}/schedules/${activeScheduleForScan.id}/face-match-verification`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          live_photo: scannedFacePhoto,
          force_fail: forceFail
        })
      });
      const data = await res.json();
      setIsMatchingFace(false);
      setMatchResult(data);

      if (data.matched) {
        setTimeout(() => {
          closeScanFaceModal();
          fetchSchedules();
          if (currentUser && currentUser.student_id) {
            fetchMySchedules(currentUser.student_id);
          }
        }, 1800);
      }
    } catch (e) {
      setIsMatchingFace(false);
      alert('Lỗi phân tích');
    }
  };

  const currentDayClass = schedules.length > 0 ? schedules[0].unit : null;

  // ================= MÀN HÌNH ĐĂNG NHẬP (KÈM GỢI Ý MÃ HỌC VIÊN + MẬT KHẨU) =================
  if (!currentUser) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center p-4">
        <div className="bg-slate-850 max-w-md w-full p-8 rounded-3xl shadow-2xl border border-slate-700 text-white space-y-6">
          <div className="text-center space-y-2">
            <div className="w-16 h-16 bg-emerald-600/20 text-emerald-400 rounded-2xl flex items-center justify-center mx-auto border border-emerald-500/30">
              <ShieldCheck className="w-10 h-10" />
            </div>
            <h2 className="text-2xl font-bold tracking-tight text-white">ĐĂNG NHẬP HỆ THỐNG</h2>
            <p className="text-xs text-slate-400">Quản Lý Gác Đêm & Nhận Ca Trực Học Viên</p>
          </div>

          {loginError && (
            <div className="bg-red-950/80 border border-red-500 text-red-200 text-xs p-3 rounded-xl flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 flex-shrink-0 text-red-400" />
              <span>{loginError}</span>
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5 flex items-center gap-1.5">
                <User className="w-4 h-4 text-emerald-400" /> Tên đăng nhập hoặc Mã Học Viên
              </label>
              <input 
                required
                placeholder="Ví dụ: admin hoặc mã HV (hv001, hv002...)"
                value={loginUsername}
                onChange={(e) => setLoginUsername(e.target.value)}
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-4 py-3 text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5 flex items-center gap-1.5">
                <Key className="w-4 h-4 text-emerald-400" /> Mật khẩu
              </label>
              <input 
                type="password"
                placeholder="Mặc định: 123456 (admin: admin123)"
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-4 py-3 text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <button
              type="submit"
              disabled={loginLoading}
              className="w-full bg-emerald-600 hover:bg-emerald-500 text-white font-bold py-3.5 rounded-xl text-sm transition cursor-pointer shadow-lg shadow-emerald-900/40 flex items-center justify-center gap-2"
            >
              <LogIn className="w-4 h-4" />
              <span>{loginLoading ? 'Đang xác thực...' : 'Đăng Nhập'}</span>
            </button>
          </form>

          {/* Gợi ý rõ ràng tài khoản & mật khẩu */}
          <div className="pt-4 border-t border-slate-800 text-xs space-y-2">
            <span className="text-slate-400 font-semibold block">Thông tin đăng nhập mặc định:</span>
            <div className="bg-slate-800/80 p-3 rounded-xl border border-slate-700 space-y-1.5 text-[11px]">
              <p>• <b>Tài khoản Học viên:</b> Tên đăng nhập là <span className="text-amber-300 font-bold font-mono">Mã học viên (vd: hv001)</span> | Mật khẩu: <span className="text-emerald-400 font-bold font-mono">123456</span></p>
              <p>• <b>Tài khoản Trực ban:</b> Tên đăng nhập: <span className="text-amber-300 font-bold font-mono">admin</span> | Mật khẩu: <span className="text-emerald-400 font-bold font-mono">admin123</span></p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ================= GIAO DIỆN CHÍNH (ĐÃ ĐĂNG NHẬP) =================
  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 flex flex-col font-sans">
      {/* HEADER */}
      <header className="bg-emerald-900 text-white shadow-md sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 py-2.5 sm:px-6 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="bg-emerald-800 p-2 rounded-lg shadow-inner">
              <ShieldCheck className="w-7 h-7 text-emerald-300" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-lg font-bold tracking-tight">HỆ THỐNG GÁC ĐÊM THÔNG MINH</h1>
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider ${
                  currentUser.role === 'ADMIN' ? 'bg-amber-400 text-slate-950' : 'bg-blue-400 text-slate-950'
                }`}>
                  {currentUser.role === 'ADMIN' ? 'TRỰC BAN QUẢN TRỊ' : `HỌC VIÊN: ${currentUser.student_code}`}
                </span>
                {isHttps && (
                  <span className="inline-flex items-center gap-1 bg-emerald-500/20 text-emerald-200 border border-emerald-400/40 text-[10px] font-bold px-2 py-0.5 rounded-full">
                    <Globe className="w-3 h-3" /> Trực tuyến toàn cầu (HTTPS)
                  </span>
                )}
              </div>
              <p className="text-xs text-emerald-200">7 Vọng gác • 4 Ca (21:30 - 05:30) • AI Quét mặt • Live Stream 24/7</p>
            </div>
          </div>

          <div className="flex items-center space-x-3">
            <div className="text-right hidden sm:block">
              <p className="text-xs font-bold text-white">{currentUser.full_name}</p>
              <p className="text-[11px] text-emerald-300">{currentUser.unit || 'Ban Chỉ huy Trực ban'}</p>
            </div>

            <button 
              onClick={handleLogout}
              className="flex items-center space-x-1 bg-red-900/80 hover:bg-red-800 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer border border-red-700 transition"
              title="Đăng xuất"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Đăng xuất</span>
            </button>
          </div>
        </div>

        {/* TABS */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 border-t border-emerald-800 flex space-x-1 overflow-x-auto">
          <button
            onClick={() => setCurrentTab('schedules')}
            className={`py-2.5 px-4 text-sm font-semibold border-b-2 flex items-center space-x-2 whitespace-nowrap cursor-pointer transition ${
              currentTab === 'schedules' ? 'border-amber-400 text-amber-300' : 'border-transparent text-emerald-100 hover:text-white'
            }`}
          >
            <Calendar className="w-4 h-4" />
            <span>Lịch gác & Nhận ca trực</span>
          </button>
          <button
            onClick={() => setCurrentTab('live-camera')}
            className={`py-2.5 px-4 text-sm font-semibold border-b-2 flex items-center space-x-2 whitespace-nowrap cursor-pointer transition ${
              currentTab === 'live-camera' ? 'border-amber-400 text-amber-300' : 'border-transparent text-emerald-100 hover:text-white'
            }`}
          >
            <Radio className="w-4 h-4 text-red-400 animate-pulse" />
            <span>Camera Trực Tiếp (7 Vọng)</span>
          </button>
          <button
            onClick={() => setCurrentTab('students')}
            className={`py-2.5 px-4 text-sm font-semibold border-b-2 flex items-center space-x-2 whitespace-nowrap cursor-pointer transition ${
              currentTab === 'students' ? 'border-amber-400 text-amber-300' : 'border-transparent text-emerald-100 hover:text-white'
            }`}
          >
            <Users className="w-4 h-4" />
            <span>Quân số & Tài khoản ({students.length})</span>
          </button>
          <button
            onClick={() => setCurrentTab('swap')}
            className={`py-2.5 px-4 text-sm font-semibold border-b-2 flex items-center space-x-2 whitespace-nowrap cursor-pointer transition ${
              currentTab === 'swap' ? 'border-amber-400 text-amber-300' : 'border-transparent text-emerald-100 hover:text-white'
            }`}
          >
            <ArrowLeftRight className="w-4 h-4" />
            <span>Đổi ca & Bàn giao</span>
          </button>
          <button
            onClick={() => setCurrentTab('stats')}
            className={`py-2.5 px-4 text-sm font-semibold border-b-2 flex items-center space-x-2 whitespace-nowrap cursor-pointer transition ${
              currentTab === 'stats' ? 'border-amber-400 text-amber-300' : 'border-transparent text-emerald-100 hover:text-white'
            }`}
          >
            <CheckSquare className="w-4 h-4" />
            <span>Thống kê</span>
          </button>
        </div>
      </header>

      {/* BODY */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 space-y-6">

        {/* BIỂU NGỮ BÁO ĐỘNG SỰ CỐ KHẨN CẤP (HIỂN THỊ TỨC THÌ TRÊN MÀN HÌNH TRỰC BAN) */}
        {isAdmin && openIncidents.length > 0 && (
          <div className="bg-red-700 text-white p-4 rounded-2xl shadow-xl border-2 border-red-400 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-6 h-6 text-amber-300 animate-bounce flex-shrink-0" />
                <h3 className="font-extrabold text-sm sm:text-base uppercase tracking-wide">
                  🚨 BÁO ĐỘNG SỰ CỐ KHẨN CẤP TẠI VỌNG GÁC ({openIncidents.length})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setAlertSoundEnabled(v => !v)}
                className="bg-red-900 hover:bg-red-950 text-xs px-3 py-1 rounded-lg font-semibold cursor-pointer"
              >
                {alertSoundEnabled ? '🔊 Tắt còi' : '🔇 Bật còi'}
              </button>
            </div>
            <div className="space-y-2">
              {openIncidents.map(inc => (
                <div key={inc.id} className="bg-black/30 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                  <div>
                    <span className="inline-block bg-amber-400 text-slate-950 font-extrabold px-2 py-0.5 rounded mr-2">
                      {inc.post_name}
                    </span>
                    <span className="font-bold text-white">{inc.description}</span>
                    <p className="text-[11px] text-red-100 mt-1">
                      Người báo: <b>{inc.reporter_name}</b> • Thời gian: {inc.created_at ? new Date(inc.created_at).toLocaleString('vi-VN') : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setCurrentTab('live-camera');
                        const targetPost = posts.find(p => p.id === inc.post_id);
                        if (targetPost) setSelectedLiveCamera(targetPost);
                      }}
                      className="bg-white/20 hover:bg-white/30 text-white px-3 py-1.5 rounded-lg font-bold cursor-pointer whitespace-nowrap"
                    >
                      Xem Cam Vọng
                    </button>
                    <button
                      type="button"
                      onClick={() => resolveIncident(inc.id)}
                      className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 px-3 py-1.5 rounded-lg font-extrabold cursor-pointer whitespace-nowrap"
                    >
                      ✓ Đã Xử Lý
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* BANNER HỌC VIÊN ĐANG ĐĂNG NHẬP */}
        {currentUser.role === 'STUDENT' && (
          <div className="bg-gradient-to-r from-blue-900 to-indigo-900 text-white p-5 rounded-2xl shadow-md border border-blue-800 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <span className="text-xs font-bold text-amber-300 uppercase tracking-wider flex items-center gap-1.5">
                <UserCheck className="w-4 h-4" /> Khu Vực Học Viên Trực Gác
              </span>
              <h3 className="text-xl font-bold">Xin chào đồng chí, {currentUser.full_name}!</h3>
              <p className="text-xs text-blue-200">
                Lớp: <span className="font-semibold text-white">{currentUser.unit}</span> • Mã HV: <span className="font-mono text-amber-200">{currentUser.student_code}</span>
              </p>
            </div>

            {mySchedules.length > 0 ? (
              <div className="bg-white/10 backdrop-blur-md p-3.5 rounded-xl border border-white/20 text-xs space-y-1.5 min-w-[260px]">
                <span className="text-amber-300 font-bold block">Ca trực sắp tới / hiện tại của bạn:</span>
                <p className="font-bold text-sm text-white">
                  {mySchedules[0].date} • {mySchedules[0].shift_name} ({mySchedules[0].start_time} - {mySchedules[0].end_time})
                </p>
                <p className="text-blue-100">Vọng: <span className="font-semibold text-amber-200">{mySchedules[0].post_name}</span></p>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {mySchedules[0].status !== 'COMPLETED' && (
                    <button
                      onClick={() => openScanFaceModal(mySchedules[0])}
                      className="flex-1 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold py-2 px-2.5 rounded-lg text-xs cursor-pointer shadow-md flex items-center justify-center gap-1 transition"
                    >
                      <ScanFace className="w-4 h-4" /> {mySchedules[0].status === 'CHECKED_IN' ? 'Quét Lại' : 'Quét Mặt Vào Ca'}
                    </button>
                  )}
                  {mySchedules[0].status === 'CHECKED_IN' && (
                    <button
                      onClick={() => {
                        setHandoverSchedule(mySchedules[0]);
                        setHandoverNote('Tình hình vọng gác bình thường, không có sự cố.');
                        setShowHandoverModal(true);
                      }}
                      className="flex-1 bg-blue-500 hover:bg-blue-400 text-white font-bold py-2 px-2.5 rounded-lg text-xs cursor-pointer shadow-md flex items-center justify-center gap-1 transition"
                    >
                      <CheckCircle className="w-4 h-4" /> Bàn Giao Ca
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setIncidentPostId(mySchedules[0].post_id);
                    setIncidentScheduleId(mySchedules[0].id);
                    setIncidentDesc('');
                    setShowIncidentModal(true);
                  }}
                  className="w-full bg-red-600 hover:bg-red-500 text-white font-extrabold py-1.5 px-3 rounded-lg text-xs cursor-pointer shadow flex items-center justify-center gap-1.5 transition"
                >
                  <AlertTriangle className="w-4 h-4" /> 🚨 Báo Sự Cố Khẩn Cấp Tại Vọng
                </button>
              </div>
            ) : (
              <div className="text-xs bg-white/10 p-3 rounded-xl border border-white/20 text-blue-200">
                Đồng chí hiện chưa có ca gác được phân công đêm nay.
              </div>
            )}
          </div>
        )}

        {/* ===================== TAB 1: LỊCH GÁC (CÓ GHI RÕ TÊN ĐĂNG NHẬP & MẬT KHẨU DƯỚI TÊN) ===================== */}
        {currentTab === 'schedules' && (
          <div className="space-y-5">
            <div className="bg-white p-4 rounded-xl shadow-sm border border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="flex items-center space-x-3">
                <span className="font-semibold text-slate-700 flex items-center gap-1.5">
                  <Calendar className="w-5 h-5 text-emerald-600" /> Ngày trực:
                </span>
                <input 
                  type="date" 
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  className="border border-slate-300 rounded-lg px-3 py-1.5 text-sm font-medium focus:ring-2 focus:ring-emerald-500"
                />
                <button 
                  onClick={fetchSchedules}
                  className="p-2 text-slate-500 hover:text-emerald-700 hover:bg-slate-100 rounded-lg cursor-pointer"
                  title="Tải lại"
                >
                  <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
                </button>
              </div>

              {currentDayClass ? (
                <div className="flex items-center space-x-2 bg-emerald-50 border border-emerald-200 px-3.5 py-1.5 rounded-lg text-xs font-bold text-emerald-800">
                  <GraduationCap className="w-4 h-4 text-emerald-600" />
                  <span>Lớp đảm nhiệm đêm {selectedDate}: <span className="text-emerald-950 font-extrabold uppercase">{currentDayClass}</span></span>
                </div>
              ) : (
                <span className="text-xs text-amber-600 bg-amber-50 px-3 py-1.5 rounded-lg border border-amber-200">
                  Chưa xếp lớp cho ngày {selectedDate}
                </span>
              )}

              {currentUser.role === 'ADMIN' && (
                <button
                  onClick={() => setShowAutoModal(true)}
                  className="bg-emerald-700 hover:bg-emerald-800 text-white font-medium px-4 py-2 rounded-lg text-sm shadow-sm flex items-center space-x-1.5 cursor-pointer transition"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>Xếp lịch Luân phiên Lớp (Mỗi lớp 1 ngày)</span>
                </button>
              )}
            </div>

            {/* 4 Ca gác */}
            {shifts.map(shift => {
              const shiftSchedules = schedules.filter(s => s.shift_id === shift.id);
              return (
                <div key={shift.id} className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
                  <div className="bg-slate-100 px-5 py-3 border-b border-slate-200 flex items-center justify-between">
                    <div className="flex items-center space-x-3">
                      <span className="bg-emerald-800 text-white text-xs font-bold px-3 py-1 rounded-md shadow-sm">
                        {shift.name}
                      </span>
                      <div className="flex items-center text-sm font-bold text-slate-800">
                        <Clock className="w-4 h-4 mr-1 text-emerald-600" />
                        {shift.start_time} - {shift.end_time} (2 tiếng)
                      </div>
                    </div>
                    <span className="text-xs text-slate-500 font-medium">
                      {shiftSchedules.length} / 7 Vọng gác
                    </span>
                  </div>

                  {shiftSchedules.length === 0 ? (
                    <div className="p-6 text-center text-slate-400 text-sm">
                      Chưa có lịch gác cho ca này vào ngày {selectedDate}.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 p-4">
                      {shiftSchedules.map(sc => {
                        const isMe = currentUser.student_id === sc.student_id;
                        return (
                          <div 
                            key={sc.id} 
                            className={`p-4 rounded-xl border flex flex-col justify-between transition-all ${
                              isMe ? 'ring-2 ring-blue-500 bg-blue-50/50' :
                              sc.verify_status === 'VERIFIED'
                                ? 'bg-emerald-50/70 border-emerald-300 shadow-xs'
                                : sc.verify_status === 'ABSENT_ALERT'
                                ? 'bg-red-50/70 border-red-300 shadow-xs'
                                : 'bg-white border-slate-200 hover:border-emerald-300 hover:shadow-xs'
                            }`}
                          >
                            <div>
                              <div className="flex items-center justify-between">
                                <span className="inline-flex items-center text-xs font-bold text-emerald-900 bg-emerald-100 px-2.5 py-0.5 rounded">
                                  <MapPin className="w-3 h-3 mr-1" />
                                  {sc.post_name}
                                </span>

                                {sc.status === 'COMPLETED' ? (
                                  <span className="flex items-center gap-1 text-[11px] font-semibold text-blue-800 bg-blue-100 px-2 py-0.5 rounded-full">
                                    <CheckCircle className="w-3 h-3 text-blue-700" /> Đã bàn giao
                                  </span>
                                ) : sc.status === 'ABSENT' || sc.attendance_status === 'ABSENT' ? (
                                  <span className="flex items-center gap-1 text-[11px] font-semibold text-red-800 bg-red-100 px-2 py-0.5 rounded-full">
                                    <AlertCircle className="w-3 h-3 text-red-600" /> Vắng mặt
                                  </span>
                                ) : sc.verify_status === 'VERIFIED' ? (
                                  sc.attendance_status === 'LATE' ? (
                                    <span className="flex items-center gap-1 text-[11px] font-semibold text-amber-900 bg-amber-200 px-2 py-0.5 rounded-full">
                                      <Clock className="w-3 h-3 text-amber-700" /> Đi muộn {sc.late_minutes || 0}p
                                    </span>
                                  ) : (
                                    <span className="flex items-center gap-1 text-[11px] font-semibold text-emerald-800 bg-emerald-200/90 px-2 py-0.5 rounded-full">
                                      <CheckCircle className="w-3 h-3 text-emerald-700" /> Đúng giờ
                                    </span>
                                  )
                                ) : sc.verify_status === 'ABSENT_ALERT' ? (
                                  <span className="flex items-center gap-1 text-[11px] font-semibold text-red-800 bg-red-200 px-2 py-0.5 rounded-full animate-bounce">
                                    <AlertTriangle className="w-3 h-3" /> Sai người!
                                  </span>
                                ) : (
                                  <span className="text-[11px] font-medium text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full">
                                    Chờ quét mặt
                                  </span>
                                )}
                              </div>

                              <div className="mt-3 flex items-start space-x-3">
                                <div className="w-12 h-12 rounded-lg border border-slate-300 overflow-hidden bg-slate-100 flex-shrink-0 flex items-center justify-center">
                                  {sc.avatar_url ? (
                                    <img src={sc.avatar_url} alt="Avatar" className="w-full h-full object-cover" />
                                  ) : (
                                    <ScanFace className="w-6 h-6 text-slate-400" />
                                  )}
                                </div>
                                <div className="flex-1 min-w-0">
                                  <div className="flex items-center gap-1">
                                    <h4 className="font-bold text-sm text-slate-900 truncate">{sc.full_name}</h4>
                                    {isMe && <span className="bg-blue-600 text-white text-[9px] font-bold px-1.5 py-0.2 rounded">BẠN</span>}
                                  </div>
                                  <p className="text-xs text-emerald-800 font-semibold">{sc.unit}</p>

                                  {/* GHI RÕ TÊN ĐĂNG NHẬP VÀ MẬT KHẨU DƯỚI TÊN HỌC VIÊN */}
                                  <div className="mt-1.5 p-1.5 bg-slate-100 rounded-lg text-[11px] font-mono border border-slate-200 space-y-0.5">
                                    <div className="text-slate-700 flex items-center justify-between">
                                      <span>Tài khoản:</span>
                                      <b className="text-blue-700">{sc.student_code.toLowerCase()}</b>
                                    </div>
                                    <div className="text-slate-700 flex items-center justify-between">
                                      <span>Mật khẩu:</span>
                                      <b className="text-emerald-700">123456</b>
                                    </div>
                                  </div>
                                </div>
                              </div>

                              {sc.snapshot_url && (
                                <div className="mt-2.5 relative rounded-lg overflow-hidden border border-slate-300 bg-black aspect-video">
                                  <img src={sc.snapshot_url} alt="Live scan" className="w-full h-full object-cover" />
                                  <span className="absolute bottom-1 right-1 bg-black/70 text-white text-[9px] px-1.5 py-0.5 rounded font-mono">
                                    {sc.checkin_time ? new Date(sc.checkin_time).toLocaleTimeString('vi-VN') : ''}
                                  </span>
                                </div>
                              )}
                              {sc.handover_note && (
                                <div className="mt-2 p-2 rounded-lg bg-blue-50 border border-blue-200 text-[11px] text-blue-900">
                                  <b>Bàn giao ca:</b> {sc.handover_note}
                                </div>
                              )}
                            </div>

                            <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs gap-1.5">
                              {isMe ? (
                                sc.status === 'CHECKED_IN' ? (
                                  <button
                                    onClick={() => {
                                      setHandoverSchedule(sc);
                                      setHandoverNote('Tình hình vọng gác bình thường, không có sự cố.');
                                      setShowHandoverModal(true);
                                    }}
                                    className="flex-1 flex items-center justify-center space-x-1.5 px-3 py-2 rounded-lg font-semibold cursor-pointer transition shadow-xs bg-indigo-600 hover:bg-indigo-700 text-white"
                                  >
                                    <CheckCircle className="w-4 h-4" />
                                    <span>Bàn Giao &amp; Kết Thúc</span>
                                  </button>
                                ) : sc.status === 'COMPLETED' ? (
                                  <span className="flex-1 text-center py-2 px-2 rounded-lg bg-blue-50 text-blue-700 font-semibold">
                                    ✓ Đã hoàn thành ca
                                  </span>
                                ) : (
                                  <button
                                    onClick={() => openScanFaceModal(sc)}
                                    className="flex-1 flex items-center justify-center space-x-1.5 px-3 py-2 rounded-lg font-semibold cursor-pointer transition shadow-xs bg-blue-600 hover:bg-blue-700 text-white"
                                  >
                                    <ScanFace className="w-4 h-4 text-blue-100" />
                                    <span>{sc.snapshot_url ? 'Quét lại khuôn mặt' : 'Nhận Ca Của Bạn'}</span>
                                  </button>
                                )
                              ) : isAdmin ? (
                                <button
                                  onClick={() => {
                                    setCurrentTab('live-camera');
                                    const targetPost = posts.find(p => p.id === sc.post_id);
                                    if (targetPost) setSelectedLiveCamera(targetPost);
                                  }}
                                  className="flex-1 flex items-center justify-center space-x-1.5 px-3 py-2 rounded-lg font-semibold cursor-pointer transition shadow-xs bg-slate-800 hover:bg-slate-900 text-white"
                                >
                                  <Eye className="w-4 h-4 text-emerald-400" />
                                  <span>Xem Camera Vọng</span>
                                </button>
                              ) : (
                                <span className="flex-1 text-center py-2 px-2 rounded-lg bg-slate-100 text-slate-400 font-medium select-none">
                                  Ca của học viên khác
                                </span>
                              )}

                              <button
                                onClick={() => {
                                  setSelectedScheduleForSwap(sc);
                                  setShowSwapModal(true);
                                }}
                                className="text-slate-500 hover:text-emerald-700 p-2 hover:bg-slate-100 rounded-lg cursor-pointer"
                                title="Xin đổi ca"
                              >
                                <ArrowLeftRight className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* ===================== TAB 2: CAMERA TRỰC TIẾP 24/24 ===================== */}
        {currentTab === 'live-camera' && (
          <div className="space-y-5">
            <div className="bg-slate-900 text-white p-5 rounded-2xl flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-xl border border-slate-800">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="w-3.5 h-3.5 rounded-full bg-red-500 animate-ping" />
                  <h3 className="font-bold text-lg tracking-wide uppercase text-white flex items-center gap-2">
                    <Video className="w-5 h-5 text-red-500" />
                    Trung Tâm Giám Sát Camera Trực Tiếp 24/24 (7 Vọng Gác)
                  </h3>
                  {isHttps && (
                    <span className="inline-flex items-center gap-1 bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 text-[11px] font-bold px-2.5 py-0.5 rounded-full">
                      <Globe className="w-3.5 h-3.5" /> Trực tuyến toàn cầu (HTTPS)
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-400 mt-1">
                  Bật camera tại vọng để phát trực tiếp 24/24 • Quản trị viên theo dõi hình ảnh thực tế bất cứ lúc nào
                </p>
              </div>

              {/* Thanh điều khiển đầu trang: Trực ban chỉ xem & bật/tắt còi; Học viên mở cam tại vọng của mình */}
              <div className="flex flex-wrap items-center gap-2 text-xs">
                {isAdmin ? (
                  <>
                    <span className="bg-slate-800 text-emerald-300 border border-emerald-500/40 px-3 py-2 rounded-lg font-semibold flex items-center gap-1.5">
                      <Eye className="w-4 h-4" /> Chế độ Trực ban: Chỉ xem Camera &amp; Lưu bằng chứng
                    </span>
                    <button
                      type="button"
                      onClick={() => setAlertSoundEnabled(v => !v)}
                      className="bg-slate-800 hover:bg-slate-700 text-amber-300 border border-slate-700 px-3 py-2 rounded-lg font-semibold cursor-pointer"
                    >
                      {alertSoundEnabled ? '🔊 Còi cảnh báo: BẬT' : '🔇 Còi cảnh báo: TẮT'}
                    </button>
                  </>
                ) : myAllowedPostIds.length > 0 ? (
                  <>
                    <select
                      value={quickSelectPostId}
                      onChange={(e) => setQuickSelectPostId(Number(e.target.value))}
                      className="bg-slate-800 text-white border border-slate-700 rounded-lg px-3 py-2 text-xs font-semibold outline-none focus:border-emerald-500"
                    >
                      {posts.filter(p => canControlPostCamera(p.id)).map(p => (
                        <option key={p.id} value={p.id}>Vọng: {p.name}</option>
                      ))}
                    </select>

                    <button
                      type="button"
                      onClick={toggleCameraFacingMode}
                      className="bg-slate-800 hover:bg-slate-700 text-emerald-300 border border-slate-700 font-semibold px-3 py-2 rounded-lg flex items-center gap-1.5 cursor-pointer transition"
                      title="Chuyển đổi giữa Camera trước và Camera sau"
                    >
                      <SwitchCamera className="w-4 h-4" />
                      <span>{cameraFacingMode === 'user' ? 'Cam Trước' : 'Cam Sau'}</span>
                    </button>

                    {broadcastingPostId ? (
                      <button
                        onClick={stopBroadcast}
                        className="bg-red-600 hover:bg-red-700 text-white font-bold px-4 py-2 rounded-lg flex items-center gap-1.5 cursor-pointer shadow-md transition"
                      >
                        <span className="w-2 h-2 rounded-full bg-white animate-pulse"></span>
                        Tắt Camera Đang Phát ({posts.find(p => p.id === broadcastingPostId)?.name})
                      </button>
                    ) : (
                      <button
                        onClick={() => startBroadcastForPost(quickSelectPostId)}
                        className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-4 py-2 rounded-lg flex items-center gap-1.5 cursor-pointer shadow-md transition"
                      >
                        <Camera className="w-4 h-4" /> {isAdmin ? 'Mở Camera Giám Sát Tại Vọng Luôn' : 'Mở Cam Tại Vọng Của Bạn'}
                      </button>
                    )}
                  </>
                ) : (
                  <span className="bg-slate-800 text-amber-300 border border-amber-500/40 px-3 py-2 rounded-lg font-medium">
                    Bạn chưa được phân công vọng gác nên không thể mở camera
                  </span>
                )}
              </div>
            </div>

            {isHttpLan && (
              <div className="bg-amber-950/90 border border-amber-500 text-amber-100 px-4 py-3 rounded-xl text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-400 flex-shrink-0" />
                  <span>Bạn đang mở qua <b>HTTP IP</b>. Để <b>bật Camera trên điện thoại/máy này</b>, hãy bấm chuyển sang địa chỉ <b>HTTPS (cổng 5443)</b>:</span>
                </div>
                <a
                  href={'https://' + window.location.hostname + ':5443'}
                  className="bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold px-3.5 py-1.5 rounded-lg text-center whitespace-nowrap shadow transition"
                >
                  Chuyển sang HTTPS để bật Cam →
                </a>
              </div>
            )}

            {broadcastError && (
              <div className="bg-red-950/80 border border-red-500 text-red-200 px-4 py-3 rounded-xl text-xs flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-red-400 flex-shrink-0" />
                <span>{broadcastError}</span>
              </div>
            )}

            {/* Cảnh báo mất tín hiệu Camera hoặc AI phát hiện sai người */}
            {(() => {
              const lostPosts = Object.values(liveFeedMeta).filter(m => m.signalLost);
              const alertSchedules = schedules.filter(s => s.verify_status === 'ABSENT_ALERT');
              if (lostPosts.length === 0 && alertSchedules.length === 0) return null;
              return (
                <div className="bg-red-950 border-2 border-red-500 text-red-100 p-4 rounded-2xl shadow-lg flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <AlertTriangle className="w-6 h-6 text-red-400 flex-shrink-0 animate-bounce" />
                    <div className="text-xs space-y-1">
                      <p className="font-bold text-sm text-white uppercase">Cảnh Báo Giám Sát Trực Đêm!</p>
                      {lostPosts.length > 0 && (
                        <p>
                          <b>Mất tín hiệu Camera (&gt;30s) dù đang trong ca:</b>{' '}
                          <span className="text-amber-300 font-bold">{lostPosts.map(p => p.postName).join(', ')}</span>
                        </p>
                      )}
                      {alertSchedules.length > 0 && (
                        <p>
                          <b>AI phát hiện sai khuôn mặt:</b>{' '}
                          <span className="text-red-300 font-bold">{alertSchedules.map(s => `${s.post_name} (${s.full_name})`).join(', ')}</span>
                        </p>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setAlertSoundEnabled(v => !v)}
                    className="bg-red-800 hover:bg-red-700 text-white px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap"
                  >
                    {alertSoundEnabled ? '🔊 Đang bật còi cảnh báo' : '🔇 Đã tắt còi'}
                  </button>
                </div>
              );
            })()}

            {/* Lưới 7 Camera 24/24 */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {posts.map(post => {
                // Ưu tiên hiển thị ca đang CHECKED_IN tại vọng, hoặc ca khớp với người đang phát cam, sau đó mới tới ca đầu tiên
                const postSchedules = schedules.filter(s => s.post_id === post.id);
                const liveStreamData = liveFeeds[post.id];
                const currentGuard =
                  postSchedules.find(s => s.status === 'CHECKED_IN') ||
                  (liveStreamData?.student_id ? postSchedules.find(s => Number(s.student_id) === Number(liveStreamData.student_id)) : null) ||
                  postSchedules[0];
                const isLocalBroadcasting = broadcastingPostId === post.id && !!broadcastStream;
                const displayImage = liveStreamData?.frame || currentGuard?.snapshot_url;
                const isLiveRecent = liveStreamData?.updated_at && (Date.now() - new Date(liveStreamData.updated_at).getTime() < 10000);

                return (
                  <div key={post.id} className={"bg-slate-900 rounded-xl overflow-hidden border shadow-lg flex flex-col justify-between transition " + (isLocalBroadcasting || isLiveRecent ? "border-emerald-500 ring-1 ring-emerald-500/40" : "border-slate-800 hover:border-slate-600")}>
                    <div className="bg-slate-800 px-3.5 py-2.5 flex items-center justify-between text-white border-b border-slate-700">
                      <div className="flex items-center space-x-2">
                        <span className={"w-2.5 h-2.5 rounded-full " + (isLocalBroadcasting || isLiveRecent ? "bg-red-500 animate-ping" : "bg-amber-400")}></span>
                        <span className="font-bold text-xs tracking-wider">{post.name}</span>
                      </div>
                      <span className={"text-[10px] px-2 py-0.5 rounded font-mono font-bold " + (isLocalBroadcasting || isLiveRecent ? "bg-red-600 text-white animate-pulse" : "bg-slate-700 text-slate-300")}>
                        {isLocalBroadcasting || isLiveRecent ? '● LIVE 24/7' : 'CHỜ TÍN HIỆU'}
                      </span>
                    </div>

                    <div className="relative aspect-video bg-black flex items-center justify-center overflow-hidden">
                      {displayImage ? (
                        <img
                          src={displayImage}
                          alt="Live Camera feed"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="text-center p-3">
                          <Video className="w-10 h-10 text-slate-600 mx-auto mb-2" />
                          <p className="text-[11px] text-slate-400 font-mono font-semibold">CAMERA CHƯA BẬT</p>
                          <p className="text-[10px] text-slate-500 mt-0.5">{post.location_desc}</p>
                        </div>
                      )}

                      <div className="absolute top-2 left-2 flex items-center gap-1.5 bg-black/75 px-2 py-0.5 rounded text-[10px] text-emerald-400 font-mono">
                        CAM 0{post.id} • {post.name.toUpperCase()}
                      </div>

                      {liveStreamData?.updated_at && (
                        <div className="absolute bottom-2 right-2 bg-black/75 px-2 py-0.5 rounded text-[10px] text-slate-200 font-mono">
                          {new Date(liveStreamData.updated_at).toLocaleTimeString('vi-VN')}
                        </div>
                      )}
                    </div>

                    <div className="p-3 bg-slate-900 text-white text-xs border-t border-slate-800 space-y-2.5">
                      <div>
                        <div className="flex items-center justify-between">
                          <span className="text-slate-400">Trạng thái:</span>
                          {currentGuard?.verify_status === 'VERIFIED' ? (
                            <span className="text-emerald-400 font-bold flex items-center gap-1">
                              <CheckCircle className="w-3 h-3" /> Đã vào ca
                            </span>
                          ) : currentGuard?.verify_status === 'ABSENT_ALERT' ? (
                            <span className="text-red-400 font-bold flex items-center gap-1 animate-pulse">
                              <AlertTriangle className="w-3 h-3" /> Không khớp!
                            </span>
                          ) : (
                            <span className="text-amber-400 font-medium">Chờ quét mặt</span>
                          )}
                        </div>
                        <p className="font-bold text-slate-100 text-sm mt-0.5 truncate">
                          {currentGuard ? `${currentGuard.full_name} (${currentGuard.shift_name})` : 'Chưa phân công ca'}
                        </p>
                        {liveStreamData?.detected_name && (
                          <p className="text-[11px] text-emerald-400 truncate">
                            Đang phát cam: <b>{liveStreamData.detected_name}</b>
                          </p>
                        )}
                      </div>

                      {/* Nút điều khiển trực tiếp */}
                      <div className="flex items-center gap-1.5 pt-1">
                        {isAdmin ? (
                          <>
                            <button
                              onClick={() => setSelectedLiveCamera(post)}
                              className="flex-1 bg-slate-800 hover:bg-slate-700 text-emerald-300 py-1.5 px-2.5 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer border border-slate-700 transition"
                              title="Phóng to xem trực tiếp"
                            >
                              <Eye className="w-3.5 h-3.5" /> Xem Trực Tiếp
                            </button>
                            {liveStreamData?.frame && (
                              <button
                                onClick={() => captureEvidenceNow(post)}
                                className="bg-amber-600 hover:bg-amber-500 text-white py-1.5 px-2.5 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer transition"
                                title="Chụp lưu ảnh bằng chứng ngay lập tức"
                              >
                                <Download className="w-3.5 h-3.5" /> Lưu
                              </button>
                            )}
                          </>
                        ) : (
                          <>
                            {canControlPostCamera(post.id) ? (
                              isLocalBroadcasting ? (
                                <button
                                  onClick={stopBroadcast}
                                  className="flex-1 bg-red-600 hover:bg-red-700 text-white py-1.5 px-2 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer transition"
                                >
                                  <Video className="w-3.5 h-3.5" /> Đang Phát (Tắt)
                                </button>
                              ) : (
                                <button
                                  onClick={() => startBroadcastForPost(post.id)}
                                  className="flex-1 bg-emerald-600 hover:bg-emerald-500 text-white py-1.5 px-2 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer transition"
                                >
                                  <Camera className="w-3.5 h-3.5" /> Mở Cam Vọng Của Bạn
                                </button>
                              )
                            ) : (
                              <span className="flex-1 bg-slate-800/80 text-slate-500 border border-slate-700/70 py-1.5 px-2 rounded-lg text-[11px] font-medium text-center select-none">
                                Không thuộc vọng của bạn
                              </span>
                            )}
                            <button
                              onClick={() => setSelectedLiveCamera(post)}
                              className="bg-slate-800 hover:bg-slate-700 text-slate-200 py-1.5 px-2.5 rounded-lg text-[11px] font-semibold flex items-center gap-1 cursor-pointer border border-slate-700 transition"
                              title="Phóng to xem trực tiếp"
                            >
                              <Maximize2 className="w-3.5 h-3.5" /> Xem
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* KHO ẢNH BẰNG CHỨNG GIÁM SÁT HẬU KIỂM (TỰ ĐỘNG LƯU MỖI 5 PHÚT + LƯU THỦ CÔNG) */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-4">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-slate-100 pb-3">
                <div>
                  <h4 className="font-bold text-slate-900 text-base flex items-center gap-2">
                    <Image className="w-5 h-5 text-emerald-700" />
                    Kho Ảnh Bằng Chứng Giám Sát Hậu Kiểm ({evidenceLogs.length} ảnh)
                  </h4>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Hệ thống tự động lưu ảnh bằng chứng khi AI quét mặt vào ca, mỗi 5 phút trong suốt ca trực và khi trực ban bấm nút Lưu.
                  </p>
                </div>

                <div className="flex items-center gap-2 text-xs">
                  <select
                    value={evidencePostFilter}
                    onChange={(e) => {
                      const val = e.target.value;
                      setEvidencePostFilter(val);
                      fetchEvidenceLogs(val);
                    }}
                    className="border border-slate-300 rounded-lg px-3 py-1.5 text-xs font-medium text-slate-700 bg-white"
                  >
                    <option value="ALL">Tất cả 7 vọng gác</option>
                    {posts.map(p => (
                      <option key={p.id} value={p.id}>{p.name}</option>
                    ))}
                  </select>

                  <button
                    type="button"
                    onClick={() => fetchEvidenceLogs(evidencePostFilter)}
                    className="bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold px-3 py-1.5 rounded-lg flex items-center gap-1.5 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" /> Làm mới
                  </button>
                </div>
              </div>

              {evidenceLogs.length === 0 ? (
                <div className="text-center py-8 text-slate-400 text-xs">
                  Chưa có ảnh bằng chứng nào được lưu. Khi học viên quét mặt vào ca hoặc bật camera vọng, ảnh bằng chứng sẽ tự động lưu tại đây.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3.5">
                  {evidenceLogs.map(log => (
                    <div key={log.id} className={`rounded-xl overflow-hidden border shadow-xs flex flex-col justify-between ${log.detected_person === 0 ? 'border-red-300 bg-red-50/40' : 'border-slate-200 bg-slate-50'}`}>
                      <div
                        className="relative aspect-video bg-black cursor-pointer overflow-hidden group"
                        onClick={() => setSelectedEvidence(log)}
                      >
                        {log.snapshot_data ? (
                          <img src={log.snapshot_data} alt="Bằng chứng" className="w-full h-full object-cover group-hover:scale-105 transition" />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-slate-500 text-xs">Không có ảnh</div>
                        )}
                        <span className={`absolute top-2 left-2 text-[10px] font-bold px-2 py-0.5 rounded ${log.detected_person === 0 ? 'bg-red-600 text-white' : 'bg-emerald-700 text-white'}`}>
                          {log.post_name}
                        </span>
                        <span className="absolute bottom-1.5 right-1.5 bg-black/75 text-white text-[10px] font-mono px-1.5 py-0.5 rounded">
                          {log.captured_at ? new Date(log.captured_at).toLocaleString('vi-VN') : ''}
                        </span>
                      </div>

                      <div className="p-2.5 text-xs space-y-1">
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-bold text-slate-800 truncate">
                            {log.student_name ? `${log.student_name} (${log.student_code})` : 'Ảnh giám sát tại vọng'}
                          </span>
                          {isAdmin && (
                            <button
                              type="button"
                              onClick={async () => {
                                if (!window.confirm('Xóa ảnh bằng chứng này?')) return;
                                await fetch(`${API_BASE}/camera/evidence/${log.id}`, { method: 'DELETE' });
                                fetchEvidenceLogs(evidencePostFilter);
                              }}
                              className="text-slate-400 hover:text-red-600 p-1 cursor-pointer"
                              title="Xóa ảnh bằng chứng"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                        <p className={`text-[11px] line-clamp-2 ${log.detected_person === 0 ? 'text-red-700 font-semibold' : 'text-slate-600'}`}>
                          {log.notes || 'Bằng chứng trực gác'}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* MODAL XEM PHÓNG TO ẢNH BẰNG CHỨNG */}
            {selectedEvidence && (
              <div className="fixed inset-0 z-50 bg-black/90 backdrop-blur-sm flex items-center justify-center p-4" onClick={() => setSelectedEvidence(null)}>
                <div className="bg-slate-900 rounded-2xl max-w-2xl w-full p-5 text-white border border-slate-700 space-y-3" onClick={(e) => e.stopPropagation()}>
                  <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                    <div>
                      <h4 className="font-bold text-sm">Bằng Chứng Giám Sát — {selectedEvidence.post_name}</h4>
                      <p className="text-xs text-slate-400 font-mono">
                        {selectedEvidence.captured_at ? new Date(selectedEvidence.captured_at).toLocaleString('vi-VN') : ''}
                        {selectedEvidence.student_name ? ` • ${selectedEvidence.student_name} (${selectedEvidence.student_code})` : ''}
                      </p>
                    </div>
                    <button onClick={() => setSelectedEvidence(null)} className="text-slate-400 hover:text-white font-bold text-lg cursor-pointer">✕</button>
                  </div>
                  <div className="bg-black rounded-xl overflow-hidden border border-slate-700">
                    <img src={selectedEvidence.snapshot_data} alt="Evidence full" className="w-full max-h-[65vh] object-contain mx-auto" />
                  </div>
                  <p className="text-xs text-slate-300 bg-slate-800 p-3 rounded-lg">{selectedEvidence.notes}</p>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ===================== TAB 3: QUÂN SỐ & DANH SÁCH TÀI KHOẢN HỌC VIÊN ===================== */}
        {currentTab === 'students' && (
          <div className="space-y-6">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
              <div>
                <h3 className="font-bold text-slate-900 text-lg flex items-center gap-2">
                  <GraduationCap className="w-6 h-6 text-emerald-700" /> Danh Sách Quân Số & Tài Khoản Học Viên
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Tất cả học viên đều có tài khoản đăng nhập để vào nhận ca
                </p>
              </div>

              {currentUser.role === 'ADMIN' && (
                <div className="flex items-center space-x-2">
                  <button
                    onClick={() => {
                      setEditingStudent(null);
                      setStudentForm({ student_code: '', full_name: '', unit: classes[0]?.unit || '', phone: '', room: '', exempt_status: 'ACTIVE', notes: '', avatar_url: '' });
                      setShowStudentModal(true);
                    }}
                    className="bg-slate-800 hover:bg-slate-900 text-white font-medium px-4 py-2 rounded-xl text-xs flex items-center space-x-1.5 cursor-pointer shadow-sm transition"
                  >
                    <Plus className="w-4 h-4" />
                    <span>+ Thêm 1 Học viên</span>
                  </button>

                  <button
                    onClick={() => {
                      setBatchClassName('');
                      setBatchNamesText('');
                      setShowBatchAddModal(true);
                    }}
                    className="bg-emerald-700 hover:bg-emerald-800 text-white font-bold px-4 py-2 rounded-xl text-xs flex items-center space-x-1.5 cursor-pointer shadow-md transition"
                  >
                    <FileText className="w-4 h-4" />
                    <span>+ Thêm Lớp Mới / Nhập Cả Lớp</span>
                  </button>
                </div>
              )}
            </div>

            {/* Thanh lọc nhanh theo từng Lớp */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setFilterClass('ALL')}
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold cursor-pointer transition ${
                  filterClass === 'ALL'
                    ? 'bg-emerald-800 text-white shadow-sm'
                    : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
                }`}
              >
                Tất cả lớp ({students.length} HV)
              </button>
              {classes.map(cls => (
                <button
                  key={cls.unit}
                  type="button"
                  onClick={() => setFilterClass(cls.unit)}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-bold cursor-pointer transition ${
                    filterClass === cls.unit
                      ? 'bg-emerald-700 text-white shadow-sm'
                      : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  Lớp {cls.unit} ({cls.total_students} HV)
                </button>
              ))}
            </div>

            {/* Bảng danh sách học viên */}
            <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-x-auto">
              <table className="w-full text-left text-sm text-slate-600">
                <thead className="bg-slate-100 text-slate-700 text-xs uppercase font-semibold border-b border-slate-200">
                  <tr>
                    <th className="px-4 py-3">Ảnh mẫu</th>
                    <th className="px-4 py-3">Họ và Tên & Tài khoản đăng nhập</th>
                    <th className="px-4 py-3">Lớp học</th>
                    <th className="px-4 py-3">Phòng / SĐT</th>
                    <th className="px-4 py-3 text-center">Số ca gác</th>
                    <th className="px-4 py-3">Trạng thái</th>
                    <th className="px-4 py-3 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {students
                    .filter(st => filterClass === 'ALL' || st.unit === filterClass)
                    .map(st => (
                    <tr key={st.id} className="hover:bg-slate-50/80 transition">
                      <td className="px-4 py-2.5">
                        <div 
                          onClick={() => openRegisterFaceModal(st)}
                          className="w-10 h-10 rounded-lg border border-slate-200 overflow-hidden bg-slate-100 flex items-center justify-center cursor-pointer hover:border-emerald-500 transition group relative"
                          title="Bấm để đăng ký / đổi ảnh mẫu"
                        >
                          {st.avatar_url ? (
                            <img src={st.avatar_url} alt="Face" className="w-full h-full object-cover" />
                          ) : (
                            <Camera className="w-4 h-4 text-slate-400 group-hover:text-emerald-600" />
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-bold text-slate-900 text-sm">{st.full_name}</p>
                        {/* HIỂN THỊ RÕ TÊN ĐĂNG NHẬP VÀ MẬT KHẨU */}
                        <div className="mt-1 flex items-center gap-3 text-xs font-mono text-slate-600">
                          <span>TK: <b className="text-blue-700">{st.student_code.toLowerCase()}</b></span>
                          <span>MK: <b className="text-emerald-700">123456</b></span>
                        </div>
                      </td>
                      <td className="px-4 py-3 font-medium text-emerald-900">{st.unit}</td>
                      <td className="px-4 py-3 text-xs">
                        {st.room && <span className="text-slate-700 font-medium mr-2">{st.room}</span>}
                        {st.phone && <span className="text-slate-500">{st.phone}</span>}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <span className="inline-block bg-slate-100 text-emerald-800 font-bold px-2.5 py-0.5 rounded-full text-xs">
                          {st.assigned_count || 0} ca
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span className={`text-xs px-2.5 py-1 rounded-full font-medium ${
                          st.exempt_status === 'ACTIVE' ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-800'
                        }`}>
                          {st.exempt_status === 'ACTIVE' ? 'Sẵn sàng' : 'Miễn gác'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right space-x-1.5">
                        <button
                          onClick={() => openRegisterFaceModal(st)}
                          className="px-2 py-1 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 rounded text-xs font-semibold cursor-pointer border border-emerald-200"
                        >
                          {st.avatar_url ? 'Đổi ảnh' : '+ Nạp ảnh'}
                        </button>
                        {currentUser.role === 'ADMIN' && (
                          <button
                            onClick={async () => {
                              if (!window.confirm('Xóa học viên này?')) return;
                              await fetch(`${API_BASE}/students/${st.id}`, { method: 'DELETE' });
                              fetchStudents();
                              fetchClasses();
                            }}
                            className="p-1.5 text-slate-400 hover:text-red-600 rounded cursor-pointer"
                            title="Xóa"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 4: ĐỔI CA */}
        {currentTab === 'swap' && (
          <div className="space-y-4">
            <div className="bg-white p-4 rounded-xl border border-slate-200">
              <h3 className="font-bold text-slate-800 text-base">Đề nghị Đổi ca gác</h3>
              <p className="text-xs text-slate-500">Phê duyệt hoặc từ chối các đề nghị đổi ca trực</p>
            </div>

            {swapRequests.length === 0 ? (
              <div className="bg-white rounded-xl p-12 text-center text-slate-400 border border-slate-200">
                <ArrowLeftRight className="w-12 h-12 mx-auto mb-3 opacity-30" />
                <p>Hiện không có yêu cầu đổi ca nào.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {swapRequests.map(req => (
                  <div key={req.id} className="bg-white rounded-xl p-5 border border-slate-200 shadow-sm flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between mb-3">
                        <span className="text-xs font-mono text-slate-400">Yêu cầu #{req.id}</span>
                        <span className={`text-xs font-semibold px-2.5 py-0.5 rounded-full ${
                          req.status === 'PENDING' ? 'bg-amber-100 text-amber-800' :
                          req.status === 'APPROVED' ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-800'
                        }`}>
                          {req.status === 'PENDING' ? 'Chờ duyệt' : req.status === 'APPROVED' ? 'Đã duyệt' : 'Đã từ chối'}
                        </span>
                      </div>

                      <div className="space-y-2 text-sm">
                        <div className="flex items-center space-x-2">
                          <span className="text-slate-500 w-24">Người xin đổi:</span>
                          <span className="font-semibold text-slate-800">{req.req_name} ({req.req_code})</span>
                        </div>
                        <div className="flex items-center space-x-2">
                          <span className="text-slate-500 w-24">Vọng & Ca:</span>
                          <span className="bg-slate-100 px-2 py-0.5 rounded text-xs font-medium text-slate-700">
                            {req.from_date} • {req.from_shift} ({req.from_post})
                          </span>
                        </div>
                        <div className="flex items-center space-x-2">
                          <span className="text-slate-500 w-24">Đổi cho:</span>
                          <span className="font-semibold text-emerald-700">{req.target_name} ({req.target_code})</span>
                        </div>
                      </div>
                    </div>

                    {req.status === 'PENDING' && currentUser.role === 'ADMIN' && (
                      <div className="flex items-center justify-end space-x-2 mt-4 pt-3 border-t border-slate-100">
                        <button
                          onClick={async () => {
                            await fetch(`${API_BASE}/swap-requests/${req.id}/reject`, { method: 'POST' });
                            fetchSwapRequests();
                          }}
                          className="px-3 py-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 text-xs font-medium cursor-pointer"
                        >
                          Từ chối
                        </button>
                        <button
                          onClick={async () => {
                            await fetch(`${API_BASE}/swap-requests/${req.id}/approve`, { method: 'POST' });
                            fetchSwapRequests();
                          }}
                          className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium cursor-pointer shadow-sm"
                        >
                          Duyệt đổi ca
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 5: THỐNG KÊ */}
        {currentTab === 'stats' && stats && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-slate-500 uppercase">Tổng Quân số</p>
                  <h3 className="text-2xl font-bold text-slate-900 mt-1">{stats.totalStudents} HV</h3>
                  <p className="text-xs text-emerald-600 mt-1 font-medium">{classes.length} Lớp luân phiên</p>
                </div>
                <div className="p-3 bg-emerald-50 text-emerald-600 rounded-xl">
                  <GraduationCap className="w-6 h-6" />
                </div>
              </div>

              <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-slate-500 uppercase">Lớp Phụ Trách Hôm Nay</p>
                  <h3 className="text-lg font-bold text-emerald-700 mt-1 truncate max-w-[170px]">{stats.todayDutyClass}</h3>
                  <p className="text-xs text-slate-400 mt-1">28 vị trí đêm nay</p>
                </div>
                <div className="p-3 bg-blue-50 text-blue-600 rounded-xl">
                  <ShieldCheck className="w-6 h-6" />
                </div>
              </div>

              <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-slate-500 uppercase">Khớp Ảnh Mẫu Vào Ca</p>
                  <h3 className="text-2xl font-bold text-emerald-600 mt-1">{stats.cameraVerified} ca</h3>
                  <p className="text-xs text-slate-500 mt-1">Tự động duyệt thành công</p>
                </div>
                <div className="p-3 bg-emerald-50 text-emerald-600 rounded-xl">
                  <UserCheck className="w-6 h-6" />
                </div>
              </div>

              <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-slate-500 uppercase">Cảnh Báo Không Khớp</p>
                  <h3 className="text-2xl font-bold text-red-600 mt-1">{stats.cameraAlerts} ca</h3>
                  <p className="text-xs text-red-500 mt-1">Phát hiện sai học viên</p>
                </div>
                <div className="p-3 bg-red-50 text-red-600 rounded-xl">
                  <ShieldAlert className="w-6 h-6" />
                </div>
              </div>
            </div>

            {/* BÁO CÁO TỔNG KẾT ĐÊM TRỰC 1 TRANG A4 (IN / XUẤT PDF CHO CHỈ HUY) */}
            {isAdmin && (
              <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                  <div className="p-3 bg-indigo-50 text-indigo-600 rounded-xl">
                    <FileText className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="font-bold text-slate-900 text-base">Biên Bản Tổng Kết Đêm Trực (Chuẩn A4 / Xuất PDF)</h3>
                    <p className="text-xs text-slate-500 mt-1">
                      Tổng hợp đầy đủ 28 ca trực, danh sách đúng giờ / đi muộn / vắng mặt, sổ bàn giao ca, sự cố khẩn cấp và ảnh bằng chứng tiêu biểu để nộp Chỉ huy sáng hôm sau.
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="date"
                    value={reportDate}
                    onChange={(e) => setReportDate(e.target.value)}
                    className="border border-slate-300 rounded-xl px-3 py-2 text-xs font-semibold text-slate-700"
                  />
                  <button
                    type="button"
                    onClick={() => openNightReport(reportDate)}
                    className="bg-indigo-700 hover:bg-indigo-800 text-white font-bold px-4 py-2.5 rounded-xl text-xs flex items-center gap-2 cursor-pointer shadow-sm transition whitespace-nowrap"
                  >
                    <FileText className="w-4 h-4" /> Xem &amp; In Biên Bản Đêm Trực (PDF)
                  </button>
                </div>
              </div>
            )}

            {/* QUẢN LÝ LƯU TRỮ DỮ LIỆU VĨNH VIỄN & SAO LƯU / KHÔI PHỤC */}
            {isAdmin && (
              <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-slate-100 pb-4">
                  <div className="flex items-start gap-3">
                    <div className={`p-3 rounded-xl ${stats.persistent ? 'bg-emerald-50 text-emerald-600' : 'bg-amber-50 text-amber-600'}`}>
                      <Database className="w-6 h-6" />
                    </div>
                    <div>
                      <h3 className="font-bold text-slate-900 text-base flex items-center gap-2">
                        Lưu Trữ Dữ Liệu Hệ Thống
                        {stats.persistent ? (
                          <span className="text-[11px] bg-emerald-100 text-emerald-700 font-bold px-2.5 py-0.5 rounded-full">
                            PostgreSQL Vĩnh Viễn
                          </span>
                        ) : (
                          <span className="text-[11px] bg-amber-100 text-amber-800 font-bold px-2.5 py-0.5 rounded-full">
                            SQLite Tạm Thời (Cần gắn DATABASE_URL trên Render)
                          </span>
                        )}
                      </h3>
                      <p className="text-xs text-slate-500 mt-1">
                        {stats.persistent
                          ? 'Dữ liệu học viên, ảnh khuôn mặt, lịch gác và nhật ký camera đang được lưu an toàn vĩnh viễn trên PostgreSQL.'
                          : 'Đang dùng SQLite cục bộ. Trên Render Free dữ liệu sẽ reset khi máy chủ khởi động lại — hãy gắn DATABASE_URL (Neon/Supabase) hoặc tải bản sao lưu bên dưới.'}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <a
                    href={`${API_BASE}/backup/export`}
                    className="inline-flex items-center gap-2 bg-emerald-700 hover:bg-emerald-800 text-white font-semibold px-4 py-2.5 rounded-xl text-xs shadow-sm transition"
                  >
                    <Download className="w-4 h-4" />
                    <span>Tải Bản Sao Lưu Toàn Bộ (.JSON)</span>
                  </a>

                  <label className="inline-flex items-center gap-2 bg-slate-800 hover:bg-slate-900 text-white font-semibold px-4 py-2.5 rounded-xl text-xs shadow-sm cursor-pointer transition">
                    <Upload className="w-4 h-4" />
                    <span>Khôi Phục Từ File Sao Lưu (.JSON)</span>
                    <input
                      type="file"
                      accept="application/json,.json"
                      className="hidden"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        if (!window.confirm('Khôi phục sẽ ghi đè dữ liệu hiện tại bằng file sao lưu. Tiếp tục?')) {
                          e.target.value = '';
                          return;
                        }
                        try {
                          const text = await file.text();
                          const json = JSON.parse(text);
                          const res = await fetch(`${API_BASE}/backup/import`, {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify(json)
                          });
                          const data = await res.json();
                          if (res.ok) {
                            alert(data.message || 'Khôi phục dữ liệu thành công!');
                            fetchInitialData();
                            fetchStats();
                          } else {
                            alert('Lỗi: ' + (data.error || 'Không thể khôi phục'));
                          }
                        } catch (err) {
                          alert('File sao lưu không đúng định dạng JSON!');
                        } finally {
                          e.target.value = '';
                        }
                      }}
                    />
                  </label>
                </div>
              </div>
            )}
          </div>
        )}
      </main>

      {/* MODAL: BÁO SỰ CỐ KHẨN CẤP TẠI VỌNG */}
      {showIncidentModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <form onSubmit={submitIncidentReport} className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4 border-2 border-red-500">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-extrabold text-red-700 text-base flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 text-red-600" /> Báo Sự Cố Khẩn Cấp Tại Vọng
              </h3>
              <button type="button" onClick={() => setShowIncidentModal(false)} className="text-slate-400 hover:text-slate-700 font-bold cursor-pointer">✕</button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Vọng gác xảy ra sự cố</label>
                <select
                  value={incidentPostId}
                  onChange={(e) => setIncidentPostId(Number(e.target.value))}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm font-semibold"
                >
                  {posts.map(p => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Chọn nhanh tình huống</label>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    'Phát hiện người lạ quanh khu vực vọng',
                    'Mất điện / Hỏng đèn chiếu sáng khu vực',
                    'Cần Trực ban ra hỗ trợ khẩn cấp',
                    'Phát hiện dấu hiệu bất thường an ninh'
                  ].map(preset => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setIncidentDesc(preset)}
                      className="bg-red-50 hover:bg-red-100 text-red-800 border border-red-200 px-2.5 py-1 rounded-lg text-[11px] font-medium cursor-pointer"
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Mô tả chi tiết sự cố *</label>
                <textarea
                  rows="3"
                  required
                  value={incidentDesc}
                  onChange={(e) => setIncidentDesc(e.target.value)}
                  placeholder="Nhập tình huống cụ thể để Trực ban xử lý ngay..."
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-red-500 outline-none"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowIncidentModal(false)} className="px-4 py-2 border border-slate-300 rounded-lg text-xs font-semibold text-slate-600 cursor-pointer">
                Hủy
              </button>
              <button type="submit" className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg text-xs font-extrabold cursor-pointer shadow">
                🚨 Gửi Báo Động Ngay
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: BÀN GIAO & KẾT THÚC CA TRỰC */}
      {showHandoverModal && handoverSchedule && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <form onSubmit={submitHandover} className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-bold text-slate-900 text-base flex items-center gap-2">
                <CheckCircle className="w-5 h-5 text-emerald-600" /> Bàn Giao &amp; Kết Thúc Ca Trực
              </h3>
              <button type="button" onClick={() => setShowHandoverModal(false)} className="text-slate-400 hover:text-slate-700 font-bold cursor-pointer">✕</button>
            </div>

            <div className="bg-slate-50 p-3 rounded-xl text-xs text-slate-700 space-y-1 border border-slate-200">
              <p><b>Vọng gác:</b> {handoverSchedule.post_name}</p>
              <p><b>Ca trực:</b> {handoverSchedule.shift_name} ({handoverSchedule.start_time} - {handoverSchedule.end_time})</p>
              <p><b>Ngày:</b> {handoverSchedule.date}</p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Ghi chú tình hình bàn giao cho ca sau &amp; Trực ban</label>
              <textarea
                rows="3"
                value={handoverNote}
                onChange={(e) => setHandoverNote(e.target.value)}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-emerald-500 outline-none"
              />
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={() => setShowHandoverModal(false)} className="px-4 py-2 border border-slate-300 rounded-lg text-xs font-semibold text-slate-600 cursor-pointer">
                Hủy
              </button>
              <button type="submit" className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-xs font-bold cursor-pointer shadow">
                Xác Nhận Bàn Giao Ca
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: BIÊN BẢN TỔNG KẾT ĐÊM TRỰC 1 TRANG A4 (IN / XUẤT PDF) */}
      {showNightReportModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-4xl w-full p-6 shadow-2xl my-auto max-h-[92vh] overflow-y-auto space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3 no-print">
              <h3 className="font-bold text-slate-900 text-base">Xem Trước Biên Bản Tổng Kết Đêm Trực (A4)</h3>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="bg-emerald-700 hover:bg-emerald-800 text-white font-bold px-4 py-2 rounded-lg text-xs cursor-pointer shadow"
                >
                  🖨️ In / Lưu PDF
                </button>
                <button
                  type="button"
                  onClick={() => setShowNightReportModal(false)}
                  className="px-3 py-2 border border-slate-300 rounded-lg text-xs font-semibold text-slate-600 cursor-pointer"
                >
                  Đóng
                </button>
              </div>
            </div>

            {loadingReport || !nightReportData ? (
              <div className="py-12 text-center text-slate-500 text-sm">Đang tổng hợp dữ liệu biên bản đêm trực...</div>
            ) : (
              <div id="night-report-printable" className="text-slate-900 space-y-4 text-xs p-2">
                <div className="text-center border-b-2 border-slate-800 pb-3 space-y-1">
                  <p className="font-bold uppercase text-[11px] tracking-wider">CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</p>
                  <p className="font-semibold text-[11px] underline">Độc lập - Tự do - Hạnh phúc</p>
                  <h2 className="text-lg font-extrabold uppercase pt-2">BIÊN BẢN TỔNG KẾT CÔNG TÁC TRỰC GÁC ĐÊM</h2>
                  <p className="text-xs text-slate-700">
                    Ngày trực: <b>{nightReportData.date}</b> • Lớp đảm nhiệm: <b>{nightReportData.duty_class}</b>
                  </p>
                </div>

                {/* Bảng tóm tắt chỉ số */}
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 text-center">
                  <div className="border border-slate-300 rounded p-2">
                    <div className="text-[10px] text-slate-500">Tổng ca</div>
                    <div className="text-base font-extrabold">{nightReportData.summary.total}</div>
                  </div>
                  <div className="border border-slate-300 rounded p-2">
                    <div className="text-[10px] text-slate-500">Đã vào ca</div>
                    <div className="text-base font-extrabold text-emerald-700">{nightReportData.summary.checkedInOrCompleted}</div>
                  </div>
                  <div className="border border-slate-300 rounded p-2">
                    <div className="text-[10px] text-slate-500">Đúng giờ</div>
                    <div className="text-base font-extrabold text-emerald-600">{nightReportData.summary.onTimeCount}</div>
                  </div>
                  <div className="border border-slate-300 rounded p-2">
                    <div className="text-[10px] text-slate-500">Đi muộn</div>
                    <div className="text-base font-extrabold text-amber-600">{nightReportData.summary.lateCount}</div>
                  </div>
                  <div className="border border-slate-300 rounded p-2">
                    <div className="text-[10px] text-slate-500">Vắng mặt</div>
                    <div className="text-base font-extrabold text-red-600">{nightReportData.summary.absentCount}</div>
                  </div>
                  <div className="border border-slate-300 rounded p-2">
                    <div className="text-[10px] text-slate-500">Sự cố / Sai mặt</div>
                    <div className="text-base font-extrabold text-red-700">{nightReportData.summary.incidentCount + nightReportData.summary.alertCount}</div>
                  </div>
                </div>

                {/* Danh sách sự cố trong đêm */}
                {nightReportData.incidents.length > 0 && (
                  <div className="space-y-1">
                    <h4 className="font-bold uppercase text-red-700">I. Danh sách sự cố khẩn cấp trong đêm:</h4>
                    <ul className="list-disc pl-5 space-y-1">
                      {nightReportData.incidents.map(inc => (
                        <li key={inc.id}>
                          <b>{inc.post_name}</b> ({inc.reporter_name}): {inc.description} — <i>{inc.status === 'RESOLVED' ? `Đã xử lý (${inc.resolved_by})` : 'Chưa xử lý'}</i>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Bảng chi tiết 28 ca */}
                <div>
                  <h4 className="font-bold uppercase mb-1.5">II. Chi tiết phân công &amp; tình hình các ca trực:</h4>
                  <table className="w-full border-collapse border border-slate-400 text-[11px]">
                    <thead>
                      <tr className="bg-slate-100">
                        <th className="border border-slate-400 px-2 py-1 text-left">Ca</th>
                        <th className="border border-slate-400 px-2 py-1 text-left">Vọng gác</th>
                        <th className="border border-slate-400 px-2 py-1 text-left">Học viên</th>
                        <th className="border border-slate-400 px-2 py-1 text-center">Giờ vào</th>
                        <th className="border border-slate-400 px-2 py-1 text-center">Kỷ luật giờ</th>
                        <th className="border border-slate-400 px-2 py-1 text-left">Bàn giao / Ghi chú</th>
                      </tr>
                    </thead>
                    <tbody>
                      {nightReportData.schedules.map(sc => (
                        <tr key={sc.id}>
                          <td className="border border-slate-400 px-2 py-1">{sc.shift_name}</td>
                          <td className="border border-slate-400 px-2 py-1 font-semibold">{sc.post_name}</td>
                          <td className="border border-slate-400 px-2 py-1">{sc.full_name} ({sc.student_code})</td>
                          <td className="border border-slate-400 px-2 py-1 text-center font-mono">
                            {sc.checkin_time ? new Date(sc.checkin_time).toLocaleTimeString('vi-VN') : '—'}
                          </td>
                          <td className="border border-slate-400 px-2 py-1 text-center font-semibold">
                            {sc.attendance_status === 'LATE'
                              ? `Đi muộn ${sc.late_minutes || 0}p`
                              : sc.attendance_status === 'ON_TIME'
                              ? 'Đúng giờ'
                              : sc.status === 'ABSENT'
                              ? 'Vắng mặt'
                              : 'Chưa vào'}
                          </td>
                          <td className="border border-slate-400 px-2 py-1">
                            {sc.handover_note || sc.verify_note || '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Chữ ký xác nhận */}
                <div className="grid grid-cols-2 gap-8 pt-6 text-center">
                  <div>
                    <p className="font-bold uppercase">TRỰC BAN ĐƠN VỊ</p>
                    <p className="italic text-[10px] text-slate-500">(Ký và ghi rõ họ tên)</p>
                    <div className="h-14" />
                  </div>
                  <div>
                    <p className="font-bold uppercase">XÁC NHẬN CỦA CHỈ HUY</p>
                    <p className="italic text-[10px] text-slate-500">(Ký và ghi rõ họ tên)</p>
                    <div className="h-14" />
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODAL: QUÉT MẶT TẠI VỌNG TỰ ĐỘNG */}
      {showScanModal && activeScheduleForScan && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-slate-900 rounded-2xl max-w-2xl w-full p-6 shadow-2xl text-white border border-slate-700 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center space-x-2">
                <ScanFace className="w-6 h-6 text-emerald-400 animate-pulse" />
                <div>
                  <h3 className="font-bold text-base text-white">Quét Khuôn Mặt Tự Động Vào Ca & Mở Cam 24/24</h3>
                  <p className="text-xs text-emerald-300">Vọng: {activeScheduleForScan.post_name} • Ca: {activeScheduleForScan.shift_name} ({activeScheduleForScan.unit})</p>
                </div>
              </div>
              <button onClick={closeScanFaceModal} className="text-slate-400 hover:text-white cursor-pointer text-lg font-bold">✕</button>
            </div>

            {autoScanCountdown !== null && autoScanCountdown > 0 && (
              <div className="bg-emerald-950/80 border border-emerald-500/60 p-3 rounded-xl flex items-center justify-between text-xs text-emerald-200">
                <div className="flex items-center gap-2">
                  <span className="w-3 h-3 rounded-full bg-emerald-400 animate-ping"></span>
                  <span>Camera vọng đang quét khuôn mặt... Hệ thống sẽ <b>tự động nhận diện sau:</b></span>
                </div>
                <span className="text-xl font-extrabold text-amber-300 bg-black/50 px-3 py-0.5 rounded-lg font-mono">
                  {autoScanCountdown}s
                </span>
              </div>
            )}

            <div className="grid grid-cols-2 gap-4">
              <div className="bg-slate-800/80 p-3 rounded-xl border border-slate-700 flex flex-col items-center">
                <span className="text-xs font-bold text-slate-300 mb-2 flex items-center gap-1">
                  <Image className="w-3.5 h-3.5 text-blue-400" /> 1. Ảnh Hồ Sơ Đăng Ký Trước
                </span>
                <div className="w-full aspect-square max-h-[190px] bg-black rounded-lg overflow-hidden border border-slate-600 flex items-center justify-center">
                  {activeScheduleForScan.avatar_url ? (
                    <img src={activeScheduleForScan.avatar_url} alt="Registered" className="w-full h-full object-cover" />
                  ) : (
                    <div className="text-center p-3 text-slate-400 text-xs">
                      <ScanFace className="w-8 h-8 mx-auto mb-1 opacity-50" />
                      Chưa nạp ảnh mẫu hồ sơ
                    </div>
                  )}
                </div>
                <p className="font-bold text-xs text-emerald-400 mt-2">{activeScheduleForScan.full_name}</p>
                <p className="text-[11px] text-slate-400 font-mono">{activeScheduleForScan.student_code} • {activeScheduleForScan.unit}</p>
              </div>

              <div className="bg-slate-800/80 p-3 rounded-xl border border-slate-700 flex flex-col items-center">
                <span className="text-xs font-bold text-emerald-300 mb-2 flex items-center gap-1">
                  <Camera className="w-3.5 h-3.5 text-emerald-400" /> 2. Camera Quét Tại Vọng (Tự Động)
                </span>
                <div className="w-full aspect-square max-h-[190px] bg-black rounded-lg overflow-hidden border border-slate-600 flex items-center justify-center relative">
                  {scannedFacePhoto ? (
                    <img src={scannedFacePhoto} alt="Live scan" className="w-full h-full object-cover" />
                  ) : (
                    <video ref={scanVideoRef} autoPlay playsInline muted className="w-full h-full object-cover" />
                  )}
                  <canvas ref={scanCanvasRef} className="hidden" />

                  <div className="absolute inset-0 pointer-events-none border-2 border-dashed border-emerald-400/70 m-3 rounded-lg flex items-center justify-center">
                    <span className="text-[10px] bg-black/70 text-emerald-300 px-2 py-0.5 rounded font-mono font-bold">
                      {scannedFacePhoto ? 'ĐÃ CHỤP' : 'GIỮ MẶT TRONG KHUNG'}
                    </span>
                  </div>

                  {isMatchingFace && (
                    <div className="absolute inset-0 bg-black/85 flex flex-col items-center justify-center space-y-2 p-2 text-center">
                      <div className="w-9 h-9 border-3 border-emerald-400 border-t-transparent rounded-full animate-spin"></div>
                      <p className="text-xs font-bold text-emerald-300 animate-pulse">{aiStatusText || 'AI FaceNet đang so khớp khuôn mặt thật...'}</p>
                    </div>
                  )}
                </div>

                {scannedFacePhoto ? (
                  <button
                    type="button"
                    onClick={() => {
                      setScannedFacePhoto(null);
                      setMatchResult(null);
                      setAutoScanCountdown(3);
                      setIsAutoScanning(true);
                      if (scanVideoRef.current && scanStream) {
                        scanVideoRef.current.srcObject = scanStream;
                      }
                    }}
                    className="mt-2 w-full bg-amber-600 hover:bg-amber-500 text-white py-1.5 rounded-lg text-xs font-bold cursor-pointer flex items-center justify-center gap-1.5 shadow"
                  >
                    <RefreshCw className="w-3.5 h-3.5" /> Quét Lại Khuôn Mặt
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleAutoCaptureAndVerify}
                    className="mt-2 w-full bg-emerald-600 hover:bg-emerald-500 text-white py-1.5 rounded-lg text-xs font-bold cursor-pointer flex items-center justify-center gap-1.5 shadow"
                  >
                    <ScanFace className="w-3.5 h-3.5" /> Quét AI Ngay & Mở Cam 24/24
                  </button>
                )}
              </div>
            </div>

            {matchResult && (
              <div className={"p-3.5 rounded-xl text-xs flex items-center space-x-3 " + (
                matchResult.matched ? "bg-emerald-950 text-emerald-200 border border-emerald-500" : "bg-red-950 text-red-200 border border-red-500"
              )}>
                {matchResult.matched ? <CheckCircle className="w-7 h-7 text-emerald-400 flex-shrink-0" /> : <AlertTriangle className="w-7 h-7 text-red-400 flex-shrink-0" />}
                <div>
                  <p className="font-bold text-sm">{matchResult.message}</p>
                  <p className="text-[11px] opacity-90">
                    {matchResult.matched
                      ? `Tỷ lệ khớp: ${matchResult.similarity} • Đã nhận ca & Đang bật Camera giám sát 24/24!`
                      : `Tỷ lệ khớp: ${matchResult.similarity} • Không đúng người trực!`}
                  </p>
                </div>
              </div>
            )}

            <div className="pt-2 flex justify-between items-center">
              <button
                type="button"
                onClick={() => executeFaceVerification(scannedFacePhoto || activeScheduleForScan.avatar_url || 'test', true)}
                className="px-3 py-1.5 bg-slate-800 hover:bg-red-950 text-slate-400 hover:text-red-300 text-xs rounded-lg cursor-pointer transition"
              >
                Test: Sai người
              </button>

              <button
                type="button"
                onClick={closeScanFaceModal}
                className="px-4 py-2 border border-slate-700 rounded-lg text-xs text-slate-300 hover:bg-slate-800 cursor-pointer"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: XEM PHÓNG TO CAMERA TRỰC TIẾP 24/24 */}
      {selectedLiveCamera && (
        <div className="fixed inset-0 z-50 bg-black/90 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-slate-900 rounded-2xl max-w-3xl w-full p-5 shadow-2xl text-white border border-slate-700 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center space-x-2">
                <span className="w-3 h-3 rounded-full bg-red-500 animate-ping"></span>
                <div>
                  <h3 className="font-bold text-base text-white flex items-center gap-2">
                    <Video className="w-5 h-5 text-red-500" />
                    Camera Giám Sát Trực Tiếp: {selectedLiveCamera.name}
                  </h3>
                  <p className="text-xs text-slate-400">{selectedLiveCamera.location_desc} • Giám sát 24/24</p>
                </div>
              </div>
              <button
                onClick={() => setSelectedLiveCamera(null)}
                className="text-slate-400 hover:text-white cursor-pointer text-lg font-bold"
              >
                ✕
              </button>
            </div>

            <div className="relative aspect-video bg-black rounded-xl overflow-hidden border border-slate-700 flex items-center justify-center">
              {broadcastingPostId === selectedLiveCamera.id && broadcastStream ? (
                <video
                  ref={modalLiveVideoRef}
                  autoPlay
                  playsInline
                  muted
                  className="w-full h-full object-cover"
                />
              ) : liveFeeds[selectedLiveCamera.id]?.frame ? (
                <img
                  src={liveFeeds[selectedLiveCamera.id].frame}
                  alt="Live video"
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="text-center p-6 space-y-3">
                  <Video className="w-16 h-16 text-slate-600 mx-auto" />
                  <p className="text-sm font-mono text-slate-300 font-bold">VỌNG NÀY CHƯA BẬT CAMERA PHÁT TRỰC TIẾP</p>
                  {canControlPostCamera(selectedLiveCamera.id) ? (
                    <button
                      onClick={() => startBroadcastForPost(selectedLiveCamera.id)}
                      className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-5 py-2.5 rounded-xl text-xs inline-flex items-center gap-2 cursor-pointer shadow-lg transition"
                    >
                      <Camera className="w-4 h-4" /> Bật Camera Giám Sát Tại Vọng Này Luôn
                    </button>
                  ) : (
                    <p className="text-xs text-amber-300">
                      {isAdmin ? 'Đang chờ học viên tại vọng này mở camera giám sát.' : 'Bạn chỉ được phép mở camera tại vọng gác được phân công của mình.'}
                    </p>
                  )}
                </div>
              )}

              <div className="absolute top-3 left-3 bg-red-600 text-white font-mono text-xs px-2.5 py-1 rounded font-bold flex items-center gap-1.5 shadow">
                <span className="w-2 h-2 rounded-full bg-white animate-pulse"></span> REC LIVE 24/7
              </div>

              <div className="absolute bottom-3 left-3 bg-black/75 px-3 py-1.5 rounded-lg text-xs font-mono text-slate-200">
                CAM 0{selectedLiveCamera.id} • {selectedLiveCamera.name}
              </div>
            </div>

            <div className="flex justify-between items-center text-xs text-slate-400 pt-1">
              <div className="flex items-center gap-2">
                {broadcastingPostId === selectedLiveCamera.id ? (
                  <>
                    <button
                      onClick={stopBroadcast}
                      className="px-3.5 py-2 bg-red-600 hover:bg-red-700 text-white font-bold rounded-lg cursor-pointer"
                    >
                      Tắt Camera Vọng Này
                    </button>
                    <button
                      type="button"
                      onClick={toggleCameraFacingMode}
                      className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-emerald-300 border border-slate-700 font-semibold rounded-lg cursor-pointer flex items-center gap-1.5"
                      title="Chuyển đổi Camera trước / sau"
                    >
                      <SwitchCamera className="w-3.5 h-3.5" />
                      <span>{cameraFacingMode === 'user' ? 'Cam Trước' : 'Cam Sau'}</span>
                    </button>
                  </>
                ) : canControlPostCamera(selectedLiveCamera.id) ? (
                  <button
                    onClick={() => startBroadcastForPost(selectedLiveCamera.id)}
                    className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-lg cursor-pointer flex items-center gap-1.5"
                  >
                    <Camera className="w-3.5 h-3.5" /> Bật Camera Vọng Này
                  </button>
                ) : isAdmin ? (
                  liveFeeds[selectedLiveCamera.id]?.frame ? (
                    <button
                      onClick={() => captureEvidenceNow(selectedLiveCamera)}
                      className="px-3.5 py-2 bg-amber-600 hover:bg-amber-500 text-white font-bold rounded-lg cursor-pointer flex items-center gap-1.5"
                    >
                      <Download className="w-3.5 h-3.5" /> Chụp Lưu Bằng Chứng
                    </button>
                  ) : (
                    <span className="text-emerald-300 font-medium">Chế độ Trực ban giám sát (chỉ xem)</span>
                  )
                ) : (
                  <span className="text-amber-300 font-medium">Chỉ được mở camera tại vọng của bạn</span>
                )}
              </div>
              <button
                onClick={() => setSelectedLiveCamera(null)}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-lg cursor-pointer"
              >
                Đóng màn hình
              </button>
            </div>
          </div>
        </div>
      )}

      {/* BỘ PHÁT CAMERA 24/24 CHẠY NGẦM + KHUNG MINI NỔI GÓC DƯỚI PHẢI */}
      <canvas ref={broadcastCanvasRef} className="hidden" />
      <div className={broadcastingPostId && broadcastStream ? "fixed bottom-4 right-4 z-40 bg-slate-900 text-white rounded-2xl shadow-2xl border-2 border-red-500/80 overflow-hidden w-64" : "hidden"}>
        <div className="bg-red-600 px-3 py-1.5 flex items-center justify-between text-[11px] font-bold">
          <span className="flex items-center gap-1.5 truncate">
            <span className="w-2 h-2 rounded-full bg-white animate-ping flex-shrink-0"></span>
            <span className="truncate">LIVE 24/24: {posts.find(p => p.id === broadcastingPostId)?.name}</span>
          </span>
          <div className="flex items-center gap-1 flex-shrink-0">
            <button
              type="button"
              onClick={toggleCameraFacingMode}
              className="bg-black/30 hover:bg-black/60 px-1.5 py-0.5 rounded text-[10px] cursor-pointer flex items-center gap-1"
              title="Đổi Camera trước / sau"
            >
              <SwitchCamera className="w-3 h-3" />
              {cameraFacingMode === 'user' ? 'Trước' : 'Sau'}
            </button>
            <button onClick={stopBroadcast} className="bg-black/30 hover:bg-black/60 px-1.5 py-0.5 rounded text-[10px] cursor-pointer">
              Tắt
            </button>
          </div>
        </div>
        <div className="relative aspect-video bg-black">
          <video ref={broadcastVideoRef} autoPlay playsInline muted className="w-full h-full object-cover" />
          <div className="absolute bottom-1.5 left-1.5 bg-black/70 text-emerald-300 text-[9px] font-mono px-1.5 py-0.5 rounded">
            Đang truyền trực tiếp về trung tâm...
          </div>
        </div>
      </div>

      {/* MODAL: NẠP ẢNH MẪU */}
      {showRegisterFaceModal && selectedStudentForFace && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b pb-3 border-slate-200">
              <h3 className="font-bold text-base text-slate-800">
                Nạp Ảnh Mẫu Hồ Sơ: {selectedStudentForFace.full_name}
              </h3>
              <button onClick={() => setShowRegisterFaceModal(false)} className="text-slate-400 hover:text-slate-600">✕</button>
            </div>

            <p className="text-xs text-slate-500">
              Lớp: <b>{selectedStudentForFace.unit}</b> • Ảnh này sẽ được lưu cố định làm khuôn mẫu chuẩn để đối chiếu khi học viên đến ca gác.
            </p>

            <div className="flex flex-col items-center space-y-3 pt-1">
              <div className="w-44 h-44 rounded-2xl border-2 border-dashed border-emerald-500 overflow-hidden bg-slate-50 flex items-center justify-center relative shadow-inner">
                {previewRegisteredFace ? (
                  <img src={previewRegisteredFace} alt="Preview" className="w-full h-full object-cover" />
                ) : (
                  <div className="text-center p-3 text-slate-400 text-xs">
                    <ScanFace className="w-12 h-12 mx-auto mb-1 text-slate-300" />
                    Chưa có ảnh khuôn mặt
                  </div>
                )}
              </div>

              <label className="bg-emerald-700 hover:bg-emerald-800 text-white px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer flex items-center gap-2 shadow-sm transition">
                <Upload className="w-4 h-4" /> Tải ảnh chân dung từ máy
                <input 
                  type="file" 
                  accept="image/*" 
                  onChange={(e) => {
                    const f = e.target.files[0];
                    if (f) {
                      const r = new FileReader();
                      r.onloadend = () => setPreviewRegisteredFace(r.result);
                      r.readAsDataURL(f);
                    }
                  }} 
                  className="hidden" 
                />
              </label>
            </div>

            <div className="flex justify-end space-x-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowRegisterFaceModal(false)}
                className="px-4 py-2 border border-slate-300 rounded-lg text-xs text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={saveStudentRegisteredFace}
                className="px-5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-xs font-bold cursor-pointer shadow-sm transition"
              >
                Lưu vào Hồ sơ
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: XẾP LỊCH THEO LỚP */}
      {showAutoModal && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl space-y-4">
            <div className="flex items-center space-x-2">
              <GraduationCap className="w-6 h-6 text-emerald-700" />
              <h3 className="font-bold text-lg text-slate-800">Xếp Lịch Phân Công Theo Lớp</h3>
            </div>
            
            <p className="text-xs text-slate-600 bg-emerald-50 p-3 rounded-lg border border-emerald-200">
              <b>Quy tắc:</b> Mỗi ngày sẽ do <b>duy nhất 1 lớp đảm nhiệm</b> toàn bộ 28 ca gác đêm (4 ca × 7 vọng). Ngày tiếp theo sẽ chuyển sang lớp khác luân phiên đều đặn.
            </p>

            <div className="space-y-3 pt-1">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Từ ngày</label>
                <input 
                  type="date" 
                  value={autoStartDate}
                  onChange={(e) => setAutoStartDate(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Đến ngày</label>
                <input 
                  type="date" 
                  value={autoEndDate}
                  onChange={(e) => setAutoEndDate(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Chọn các lớp tham gia luân phiên ({selectedClassesForAuto.length} lớp):
                </label>
                <div className="space-y-1.5 max-h-36 overflow-y-auto border border-slate-200 p-2.5 rounded-lg bg-slate-50">
                  {classes.map(cls => (
                    <label key={cls.unit} className="flex items-center space-x-2 text-xs text-slate-700 select-none cursor-pointer">
                      <input 
                        type="checkbox"
                        checked={selectedClassesForAuto.includes(cls.unit)}
                        onChange={(e) => {
                          if (e.target.checked) {
                            setSelectedClassesForAuto([...selectedClassesForAuto, cls.unit]);
                          } else {
                            setSelectedClassesForAuto(selectedClassesForAuto.filter(c => c !== cls.unit));
                          }
                        }}
                        className="rounded text-emerald-600 focus:ring-emerald-500"
                      />
                      <span className="font-medium">{cls.unit}</span>
                      <span className="text-[10px] text-slate-500">({cls.active_students} HV sẵn sàng)</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="flex items-center space-x-2 pt-1">
                <input 
                  type="checkbox"
                  id="overwriteCheckbox"
                  checked={autoOverwrite}
                  onChange={(e) => setAutoOverwrite(e.target.checked)}
                  className="rounded text-emerald-600 focus:ring-emerald-500"
                />
                <label htmlFor="overwriteCheckbox" className="text-xs text-slate-700 select-none cursor-pointer">
                  Ghi đè nếu các ngày này đã có lịch trước đó
                </label>
              </div>
            </div>

            <div className="flex justify-end space-x-2 pt-3">
              <button
                onClick={() => setShowAutoModal(false)}
                className="px-4 py-2 border border-slate-300 rounded-lg text-sm text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                Hủy
              </button>
              <button
                onClick={handleAutoGenerate}
                disabled={loading || selectedClassesForAuto.length === 0}
                className="px-5 py-2 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white rounded-lg text-sm font-semibold cursor-pointer shadow-sm transition"
              >
                {loading ? 'Đang xếp...' : 'Bắt đầu xếp lịch theo lớp'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL SWAP */}
      {showSwapModal && selectedScheduleForSwap && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4">
          <form onSubmit={async (e) => {
            e.preventDefault();
            if (!targetStudentId) return alert('Vui lòng chọn học viên');
            const res = await fetch(`${API_BASE}/swap-requests`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                request_student_id: selectedScheduleForSwap.student_id,
                target_student_id: Number(targetStudentId),
                from_schedule_id: selectedScheduleForSwap.id,
                reason: swapReason
              })
            });
            if (res.ok) {
              alert('Đã gửi yêu cầu đổi ca');
              setShowSwapModal(false);
              setSelectedScheduleForSwap(null);
              setSwapReason('');
            }
          }} className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl space-y-4">
            <h3 className="font-bold text-lg text-slate-800">Đổi Ca Gác</h3>
            
            <div className="bg-slate-50 p-3 rounded-lg text-xs space-y-1 text-slate-600">
              <p><span className="font-semibold text-slate-800">Học viên hiện tại:</span> {selectedScheduleForSwap.full_name} ({selectedScheduleForSwap.student_code})</p>
              <p><span className="font-semibold text-slate-800">Lớp:</span> {selectedScheduleForSwap.unit}</p>
              <p><span className="font-semibold text-slate-800">Vọng:</span> {selectedScheduleForSwap.post_name}</p>
              <p><span className="font-semibold text-slate-800">Ca:</span> {selectedScheduleForSwap.shift_name} ({selectedScheduleForSwap.start_time} - {selectedScheduleForSwap.end_time})</p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Chọn Học Viên Thay Thế *</label>
              <select 
                required
                value={targetStudentId}
                onChange={(e) => setTargetStudentId(e.target.value)}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-emerald-500"
              >
                <option value="">-- Chọn học viên --</option>
                {students
                  .filter(s => s.id !== selectedScheduleForSwap.student_id && s.exempt_status === 'ACTIVE')
                  .map(s => (
                    <option key={s.id} value={s.id}>
                      {s.full_name} ({s.student_code}) - {s.unit}
                    </option>
                  ))
                }
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Lý do</label>
              <textarea 
                rows="2"
                placeholder="Lý do xin đổi ca trực..."
                value={swapReason}
                onChange={(e) => setSwapReason(e.target.value)}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div className="flex justify-end space-x-2 pt-2">
              <button
                type="button"
                onClick={() => setShowSwapModal(false)}
                className="px-4 py-2 border border-slate-300 rounded-lg text-sm text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-sm font-semibold cursor-pointer shadow-sm transition"
              >
                Gửi yêu cầu
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: THÊM / SỬA 1 HỌC VIÊN (CHO TRỰC BAN) */}
      {showStudentModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!studentForm.full_name.trim() || !studentForm.unit.trim()) {
                return alert('Vui lòng nhập Họ và tên học viên và Tên lớp!');
              }
              try {
                const url = editingStudent
                  ? `${API_BASE}/students/${editingStudent.id}`
                  : `${API_BASE}/students`;
                const method = editingStudent ? 'PUT' : 'POST';
                const res = await fetch(url, {
                  method,
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify(studentForm)
                });
                const data = await res.json();
                if (!res.ok) return alert('Lỗi: ' + (data.error || 'Không thể lưu học viên'));
                alert(data.message || (editingStudent ? 'Đã cập nhật học viên!' : 'Đã thêm học viên thành công!'));
                setShowStudentModal(false);
                setEditingStudent(null);
                fetchStudents();
                fetchClasses();
                fetchSchedules();
              } catch (err) {
                alert('Lỗi kết nối khi lưu học viên!');
              }
            }}
            className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-bold text-slate-900 text-base flex items-center gap-2">
                <UserPlus className="w-5 h-5 text-emerald-700" />
                {editingStudent ? 'Cập Nhật Thông Tin Học Viên' : 'Thêm Học Viên Mới'}
              </h3>
              <button type="button" onClick={() => setShowStudentModal(false)} className="text-slate-400 hover:text-slate-700 font-bold cursor-pointer">✕</button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Họ và tên học viên *</label>
                <input
                  type="text"
                  required
                  placeholder="Ví dụ: Nguyễn Văn Minh"
                  value={studentForm.full_name}
                  onChange={(e) => setStudentForm({ ...studentForm, full_name: e.target.value })}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-emerald-500 outline-none"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Tên lớp * (chọn lớp có sẵn hoặc gõ tên lớp mới)</label>
                <input
                  type="text"
                  required
                  list="existing-classes-datalist"
                  placeholder="Ví dụ: B5D14, B6D14..."
                  value={studentForm.unit}
                  onChange={(e) => setStudentForm({ ...studentForm, unit: e.target.value })}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-emerald-500 outline-none"
                />
                <datalist id="existing-classes-datalist">
                  {classes.map(c => (
                    <option key={c.unit} value={c.unit} />
                  ))}
                </datalist>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Mã HV (để trống tự tạo)</label>
                  <input
                    type="text"
                    placeholder="VD: HV201"
                    value={studentForm.student_code}
                    onChange={(e) => setStudentForm({ ...studentForm, student_code: e.target.value })}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-emerald-500 outline-none"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Trạng thái gác</label>
                  <select
                    value={studentForm.exempt_status}
                    onChange={(e) => setStudentForm({ ...studentForm, exempt_status: e.target.value })}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-emerald-500 outline-none"
                  >
                    <option value="ACTIVE">Sẵn sàng</option>
                    <option value="EXEMPT">Miễn gác</option>
                    <option value="TEMPORARY_OFF">Nghỉ tạm thời</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Phòng ở</label>
                  <input
                    type="text"
                    placeholder="VD: P105E4"
                    value={studentForm.room}
                    onChange={(e) => setStudentForm({ ...studentForm, room: e.target.value })}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-emerald-500 outline-none"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Số điện thoại</label>
                  <input
                    type="text"
                    placeholder="VD: 0912345678"
                    value={studentForm.phone}
                    onChange={(e) => setStudentForm({ ...studentForm, phone: e.target.value })}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-emerald-500 outline-none"
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowStudentModal(false)}
                className="px-4 py-2 border border-slate-300 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                className="px-5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-xs font-bold cursor-pointer shadow"
              >
                {editingStudent ? 'Lưu Thay Đổi' : 'Thêm Học Viên'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: THÊM LỚP MỚI & NHẬP NHANH CẢ LỚP (CHO TRỰC BAN) */}
      {showBatchAddModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!batchClassName.trim() || !batchNamesText.trim()) {
                return alert('Vui lòng nhập Tên lớp và danh sách học viên!');
              }
              setBatchLoading(true);
              try {
                const res = await fetch(`${API_BASE}/students/batch-add`, {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    unit: batchClassName.trim(),
                    student_names: batchNamesText
                  })
                });
                const data = await res.json();
                if (!res.ok) return alert('Lỗi: ' + (data.error || 'Không thể thêm lớp'));
                alert(data.message);
                setShowBatchAddModal(false);
                setBatchClassName('');
                setBatchNamesText('');
                await fetchStudents();
                await fetchClasses();
              } catch (err) {
                alert('Lỗi kết nối khi nhập danh sách lớp!');
              } finally {
                setBatchLoading(false);
              }
            }}
            className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-bold text-slate-900 text-base flex items-center gap-2">
                <GraduationCap className="w-5 h-5 text-emerald-700" />
                Thêm Lớp Mới &amp; Nhập Nhanh Danh Sách Cả Lớp
              </h3>
              <button type="button" onClick={() => setShowBatchAddModal(false)} className="text-slate-400 hover:text-slate-700 font-bold cursor-pointer">✕</button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Tên lớp mới (hoặc tên lớp muốn thêm quân số) *</label>
                <input
                  type="text"
                  required
                  placeholder="Ví dụ: B6D14, B7D14, C1D15..."
                  value={batchClassName}
                  onChange={(e) => setBatchClassName(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm font-semibold focus:ring-2 focus:ring-emerald-500 outline-none"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Dán danh sách học viên (mỗi học viên 1 dòng) *
                </label>
                <p className="text-[11px] text-slate-500 mb-1.5">
                  Chỉ cần dán cột Họ và tên (hệ thống tự cấp mã HV và tài khoản mật khẩu <b>123456</b>), hoặc định dạng: <code>Mã HV, Họ tên, Phòng, SĐT</code>
                </p>
                <textarea
                  rows="8"
                  required
                  placeholder={"Nguyễn Văn An\nTrần Thị Bình\nLê Hoàng Cường\n..."}
                  value={batchNamesText}
                  onChange={(e) => setBatchNamesText(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm font-mono focus:ring-2 focus:ring-emerald-500 outline-none"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowBatchAddModal(false)}
                className="px-4 py-2 border border-slate-300 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={batchLoading}
                className="px-5 py-2 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white rounded-lg text-xs font-bold cursor-pointer shadow"
              >
                {batchLoading ? 'Đang thêm lớp...' : 'Tạo Lớp & Thêm Danh Sách'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
