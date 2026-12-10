import { useEffect, useState, useMemo, useRef } from "react";
import { Link } from "react-router-dom";
import toast from "react-hot-toast";
import {
  Car,
  CheckCircle2,
  AlertTriangle,
  ParkingSquare,
  Navigation,
  ArrowRight,
  RotateCcw,
  PencilRuler,
  Layers,
  MapPin,
  TrendingUp,
  Camera,
  X,
} from "lucide-react";

import { supabase } from "../lib/supabaseClient";
import { getCampuses, getParkingLots } from "../features/map-editor/service/mapService";
import { loadMapFromDatabase } from "../features/map-editor/service/mapPersistenceService";
import LiveMapCanvas from "../features/dashboard/components/LiveMapCanvas";
import { findPathAStar, getSlotEntryPoint, getGateRoadPort } from "../utils/pathfinding";

import "../styles/dashboard.css";

export default function Home() {
  // 1. Quản lý Cơ sở và Bãi xe
  const [campuses, setCampuses] = useState([]);
  const [lots, setLots] = useState([]);
  const [campusId, setCampusId] = useState("");
  const [lotId, setLotId] = useState("");
  const [loadingLots, setLoadingLots] = useState(false);

  // 2. Dữ liệu bản đồ từ CSDL
  const [mapData, setMapData] = useState(null);
  const [floors, setFloors] = useState([]);
  const [floorsData, setFloorsData] = useState({});
  const [rampConnections, setRampConnections] = useState([]);
  const [currentFloorId, setCurrentFloorId] = useState(null);
  const [loadingMap, setLoadingMap] = useState(false);

  // 3. Đường đi thuật toán A* và ô đỗ đang chọn
  const [activePath, setActivePath] = useState([]);
  const [routeSummary, setRouteSummary] = useState(null);
  const [selectedSlot, setSelectedSlot] = useState(null);

  const [isFaceCameraOpen, setIsFaceCameraOpen] = useState(false);
  const [faceCameraError, setFaceCameraError] = useState("");
  const [isFaceCameraReady, setIsFaceCameraReady] = useState(false);
  const [isFaceRecognizing, setIsFaceRecognizing] = useState(false);
  const [faceRecognitionResult, setFaceRecognitionResult] = useState(null);
  const videoRef = useRef(null);
  const cameraStreamRef = useRef(null);

  useEffect(() => {
    if (!isFaceCameraOpen) return undefined;

    let active = true;

    async function startCamera() {
      if (!navigator.mediaDevices?.getUserMedia) {
        setFaceCameraError(
          "Trình duyệt không hỗ trợ camera. Hãy dùng HTTPS hoặc localhost."
        );
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "user" } },
          audio: false,
        });

        if (!active) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }

        cameraStreamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
        setIsFaceCameraReady(true);
      } catch (error) {
        if (!active) return;
        setFaceCameraError(
          error.name === "NotAllowedError"
            ? "Chưa được cấp quyền camera. Hãy cho phép camera trong trình duyệt."
            : `Không thể mở camera: ${error.message}`
        );
      }
    }

    startCamera();
    return () => {
      active = false;
      cameraStreamRef.current?.getTracks().forEach((track) => track.stop());
      cameraStreamRef.current = null;
    };
  }, [isFaceCameraOpen]);

  function openFaceCamera() {
    setFaceCameraError("");
    setFaceRecognitionResult(null);
    setIsFaceCameraReady(false);
    setIsFaceCameraOpen(true);
  }

  function closeFaceCamera() {
    setIsFaceCameraOpen(false);
    setFaceRecognitionResult(null);
    setFaceCameraError("");
    setIsFaceCameraReady(false);
  }

  async function recognizeFaceFromCamera() {
    const backendBaseUrl = import.meta.env.VITE_BACKEND_BASE_URL
      ?.trim()
      .replace(/\/+$/, "");

    if (!backendBaseUrl) {
      toast.error("Thiếu VITE_BACKEND_BASE_URL trong file .env của admin.");
      return;
    }

    const video = videoRef.current;
    if (!video || video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) {
      toast.error("Camera chưa sẵn sàng. Vui lòng đợi rồi thử lại.");
      return;
    }

    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const context = canvas.getContext("2d");
    if (!context) {
      toast.error("Không thể chụp ảnh từ camera.");
      return;
    }
    context.drawImage(video, 0, 0, canvas.width, canvas.height);

    const imageBlob = await new Promise((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.9)
    );
    if (!imageBlob) {
      toast.error("Không thể tạo ảnh để nhận diện.");
      return;
    }

    const imageUrl = canvas.toDataURL("image/jpeg", 0.9);
    const formData = new FormData();
    formData.append("file", imageBlob, "admin-camera.jpg");

    setIsFaceRecognizing(true);
    setFaceRecognitionResult(null);

    try {
      const response = await fetch(
        `${backendBaseUrl}/api/face/recognize`,
        { method: "POST", body: formData }
      );
      let result;
      try {
        result = await response.json();
      } catch {
        throw new Error("Backend trả về dữ liệu không hợp lệ.");
      }

      if (!response.ok) {
        const detail =
          typeof result.detail === "string"
            ? result.detail
            : `Backend trả về lỗi ${response.status}.`;
        throw new Error(detail);
      }

      setFaceRecognitionResult({
        ...result,
        imageUrl,
      });

      if (result.matched) {
        toast.success(`Đã nhận diện: ${result.full_name || "người dùng"}`);
      } else {
        toast.error("Không nhận diện được người dùng.");
      }
    } catch (error) {
      toast.error(`Không thể nhận diện khuôn mặt: ${error.message}`);
    } finally {
      setIsFaceRecognizing(false);
    }
  }

  // ==========================================
  // TẢI DANH SÁCH CƠ SỞ (Mặc định chọn Cơ sở đầu tiên)
  // ==========================================
  useEffect(() => {
    let active = true;

    async function fetchCampuses() {
      try {
        const data = await getCampuses();
        if (!active) return;
        setCampuses(data);

        // Mặc định chọn cơ sở đầu tiên (Cơ sở 1)
        if (data && data.length > 0) {
          setCampusId((prev) => prev || data[0].id);
        }
      } catch (err) {
        console.error("Lỗi tải cơ sở:", err);
      }
    }

    fetchCampuses();
    return () => {
      active = false;
    };
  }, []);

  // ==========================================
  // TẢI DANH SÁCH BÃI XE THEO CƠ SỞ (Mặc định chọn Bãi đầu tiên)
  // ==========================================
  useEffect(() => {
    if (!campusId) return;

    let active = true;

    async function fetchLots() {
      setLoadingLots(true);
      try {
        const data = await getParkingLots(campusId);
        if (!active) return;
        setLots(data);

        // Mặc định chọn bãi xe đầu tiên (Bãi 1)
        if (data && data.length > 0) {
          setLotId(data[0].id);
        } else {
          setLotId("");
          setMapData(null);
        }
      } catch (err) {
        console.error("Lỗi tải bãi xe:", err);
      } finally {
        if (active) setLoadingLots(false);
      }
    }

    fetchLots();
    return () => {
      active = false;
    };
  }, [campusId]);

  // ==========================================
  // TẢI BẢN ĐỒ TỪ CSDL SUPABASE KHI CHỌN BÃI XE
  // ==========================================
  useEffect(() => {
    let active = true;

    async function fetchMap() {
      if (!lotId) {
        setMapData(null);
        setFloors([]);
        setFloorsData({});
        return;
      }

      setLoadingMap(true);
      setActivePath([]);
      setRouteSummary(null);
      setSelectedSlot(null);

      try {
        const res = await loadMapFromDatabase(lotId);
        if (!active) return;

        if (res.hasData && res.floors.length > 0) {
          setMapData(res);
          setFloors(res.floors);
          setFloorsData(res.floorsData);
          setRampConnections(res.rampConnections || []);
          setCurrentFloorId(res.floors[0].id);
        } else {
          setMapData(null);
          setFloors([]);
          setFloorsData({});
        }
      } catch (err) {
        console.error("Lỗi tải bản đồ từ CSDL:", err);
      } finally {
        if (active) setLoadingMap(false);
      }
    }

    fetchMap();
    return () => {
      active = false;
    };
  }, [lotId]);

  // ==========================================
  // LẮNG NGHE SUPABASE REALTIME ĐỂ CẬP NHẬT TRẠNG THÁI Ô ĐỖ TỨC THÌ
  // ==========================================
  useEffect(() => {
    if (!lotId) return;

    const channel = supabase
      .channel(`realtime-dashboard-${lotId}`)
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "parking_slots" },
        (payload) => {
          const updatedSlot = payload.new;

          // Cập nhật trạng thái slot trong floorsData
          setFloorsData((prev) => {
            const next = { ...prev };
            for (const fId of Object.keys(next)) {
              next[fId] = {
                ...next[fId],
                objects: next[fId].objects.map((obj) => {
                  if (obj.slot_id === updatedSlot.id) {
                    return { ...obj, status: updatedSlot.status };
                  }
                  return obj;
                }),
              };
            }
            return next;
          });
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [lotId]);

  // ==========================================
  // TÍNH TOÁN THỐNG KÊ (TRỐNG, CÓ XE, BẢO TRÌ)
  // ==========================================
  const stats = useMemo(() => {
    let total = 0;
    let available = 0;
    let occupied = 0;
    let maintenance = 0;

    for (const f of floors) {
      const fObjects = floorsData[f.id]?.objects || [];
      for (const obj of fObjects) {
        if (obj.type === "slot") {
          total++;
          if (obj.status === "occupied") occupied++;
          else if (obj.status === "maintenance") maintenance++;
          else available++;
        }
      }
    }

    const rate = total > 0 ? Math.round((occupied / total) * 100) : 0;
    return { total, available, occupied, maintenance, rate };
  }, [floors, floorsData]);

  // ==========================================
  // THUẬT TOÁN A*: TÌM ĐƯỜNG ĐẾN Ô ĐỖ BẤT KỲ
  // ==========================================
  function runPathfindingToSlot(slot, targetFloorId) {
    if (!slot || !targetFloorId) return;

    // 1. Tìm cổng vào (gate_in) ở tầng thấp nhất (thường là Tầng 1)
    let startNode = null;
    let gateObj = null;
    const sortedFloors = [...floors].sort(
      (a, b) => (a.level_number || 1) - (b.level_number || 1)
    );

    for (const f of sortedFloors) {
      const fObjs = floorsData[f.id]?.objects || [];
      const gate = fObjs.find(
        (o) => o.type === "gate_in" || o.type === "gate"
      );
      if (gate) {
        gateObj = gate;
        const port = getGateRoadPort(gate, floorsData[f.id]?.roadCells || []);
        startNode = {
          x: port.x,
          y: port.y,
          floorId: f.id,
        };
        break;
      }
    }

    if (!startNode || !gateObj) {
      toast.error("Không tìm thấy Cổng vào (gate_in) trong bãi xe!");
      return;
    }

    // 2. Tìm điểm tiếp cận ô đỗ theo đúng hướng mặt tiền (access_side)
    const targetFloorData = floorsData[targetFloorId];
    const roadCells = targetFloorData?.roadCells || [];
    const entryPoint = getSlotEntryPoint(slot, roadCells);

    const goalNode = {
      x: entryPoint.x,
      y: entryPoint.y,
      floorId: targetFloorId,
    };

    // 3. Thực thi thuật toán A* buộc xe chỉ đi trên đường
    const rawPath = findPathAStar({
      startNode,
      goalNode,
      floorsData,
      rampConnections,
    });

    if (!rawPath || rawPath.length === 0) {
      toast.error(
        `Không tìm được đường đi từ Cổng vào đến ô ${slot.label}! Kiểm tra xem đường đi có bị đứt quãng không.`
      );
      return;
    }

    // Nối thêm điểm xuất phát từ trong cổng và điểm kết thúc vào tâm ô đỗ
    const fullPath = [
      {
        x: gateObj.x + Math.floor((gateObj.width || 2) / 2),
        y: gateObj.y + Math.floor((gateObj.height || 3) / 2),
        floorId: startNode.floorId,
      },
      ...rawPath,
      {
        x: slot.x + Math.floor((slot.width || 2) / 2),
        y: slot.y + Math.floor((slot.height || 2) / 2),
        floorId: targetFloorId,
      },
    ];

    setActivePath(fullPath);

    // Kiểm tra tuyến đường có đi qua nhiều tầng không
    const floorsInPath = [...new Set(fullPath.map((p) => p.floorId))];
    const isMultiFloor = floorsInPath.length > 1;

    const startFloorName =
      floors.find((f) => f.id === startNode.floorId)?.name || "Tầng 1";
    const targetFloorName =
      floors.find((f) => f.id === targetFloorId)?.name || "Tầng 2";

    setRouteSummary({
      slotCode: slot.label,
      targetFloorId,
      targetFloorName,
      isMultiFloor,
      stepCount: fullPath.length,
      startFloorName,
    });

    // Chuyển sang xem tầng có cổng vào trước, hoặc tầng đích
    if (isMultiFloor && currentFloorId !== startNode.floorId) {
      setCurrentFloorId(startNode.floorId);
    } else if (!isMultiFloor) {
      setCurrentFloorId(targetFloorId);
    }

    toast.success(
      `Đã tìm thấy tuyến đường đến ô ${slot.label} (${fullPath.length} bước)!`
    );
  }



  // ==========================================
  // ĐỔI TRẠNG THÁI Ô KHI ADMIN CLICK TRỰC TIẾP
  // ==========================================
  async function handleToggleSlotStatus(slot) {
    if (!slot || !slot.slot_id) return;
    const nextStatus = slot.status === "occupied" ? "available" : "occupied";

    try {
      const { error } = await supabase
        .from("parking_slots")
        .update({ status: nextStatus, updated_at: new Date().toISOString() })
        .eq("id", slot.slot_id);

      if (error) throw error;

      setFloorsData((prev) => {
        const next = { ...prev };
        for (const fId of Object.keys(next)) {
          next[fId] = {
            ...next[fId],
            objects: next[fId].objects.map((o) =>
              o.id === slot.id ? { ...o, status: nextStatus } : o
            ),
          };
        }
        return next;
      });

      setSelectedSlot((prev) =>
        prev ? { ...prev, status: nextStatus } : null
      );

      toast.success(`Đã đổi ô ${slot.label} sang ${nextStatus === "occupied" ? "CÓ XE" : "TRỐNG"}!`);
    } catch (err) {
      toast.error("Không thể cập nhật trạng thái ô: " + err.message);
    }
  }

  const currentFloorData = currentFloorId ? floorsData[currentFloorId] : null;

  return (
    <div className="dashboard-page">
      {/* 1. Header & Bộ chọn Cơ sở, Bãi xe */}
      <div className="dashboard-header">
        <div className="dashboard-title">
          <h2>Tổng quan bãi đỗ xe</h2>
          <p>Giám sát ô đỗ thời gian thực và mô phỏng dẫn đường thuật toán A*.</p>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "12px", flexWrap: "wrap" }}>
          <label style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "13px", fontWeight: "600", color: "#475569" }}>
            <MapPin size={16} color="#0284c7" />
            Cơ sở:
            <select
              value={campusId}
              onChange={(e) => {
                setCampusId(e.target.value);
                setLotId("");
              }}
              style={{
                padding: "6px 12px",
                borderRadius: "8px",
                border: "1px solid #cbd5e1",
                fontSize: "13px",
                fontWeight: "600",
                background: "#ffffff",
              }}
            >
              {campuses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code} - {c.name}
                </option>
              ))}
            </select>
          </label>

          <label style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "13px", fontWeight: "600", color: "#475569" }}>
            <ParkingSquare size={16} color="#10b981" />
            Bãi xe:
            <select
              value={lotId}
              disabled={loadingLots || lots.length === 0}
              onChange={(e) => setLotId(e.target.value)}
              style={{
                padding: "6px 12px",
                borderRadius: "8px",
                border: "1px solid #cbd5e1",
                fontSize: "13px",
                fontWeight: "600",
                background: "#ffffff",
              }}
            >
              {lots.length === 0 ? (
                <option value="">Không có bãi xe</option>
              ) : (
                lots.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))
              )}
            </select>
          </label>

          <button
            type="button"
            className="btn-face-camera"
            onClick={openFaceCamera}
          >
            <Camera size={16} />
            Mở camera nhận diện
          </button>
        </div>
      </div>

      {/* 2. Trường hợp bãi xe chưa có bản đồ */}
      {!loadingMap && (!mapData || floors.length === 0) ? (
        <div className="empty-state-box">
          <PencilRuler size={48} color="#94a3b8" />
          <h3>Bãi xe này chưa có bản đồ sơ đồ</h3>
          <p>
            Vui lòng chuyển sang trang <strong>Thiết kế bản đồ</strong> để vẽ các tầng, bố trí ô đỗ, đường đi và xuất bản lên CSDL.
          </p>
          <Link
            to="/map-editor"
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "8px",
              padding: "10px 20px",
              background: "#0284c7",
              color: "#ffffff",
              borderRadius: "8px",
              fontWeight: "600",
              textDecoration: "none",
            }}
          >
            <PencilRuler size={16} />
            Đến trang Thiết kế bản đồ
          </Link>
        </div>
      ) : (
        <>
          {/* 3. Thẻ thống kê thời gian thực */}
          <div className="stats-grid">
            <div className="stat-card" style={{ borderLeft: "4px solid #22c55e" }}>
              <div className="stat-icon" style={{ background: "#dcfce7", color: "#16a34a" }}>
                <CheckCircle2 size={26} />
              </div>
              <div className="stat-info">
                <span className="stat-label">Vị trí trống</span>
                <span className="stat-value" style={{ color: "#16a34a" }}>
                  {stats.available}
                </span>
                <span className="stat-sub">Sẵn sàng nhận xe</span>
              </div>
            </div>

            <div className="stat-card" style={{ borderLeft: "4px solid #ef4444" }}>
              <div className="stat-icon" style={{ background: "#fee2e2", color: "#dc2626" }}>
                <Car size={26} />
              </div>
              <div className="stat-info">
                <span className="stat-label">Vị trí có xe</span>
                <span className="stat-value" style={{ color: "#dc2626" }}>
                  {stats.occupied}
                </span>
                <span className="stat-sub">Đang đỗ xe</span>
              </div>
            </div>

            <div className="stat-card" style={{ borderLeft: "4px solid #f59e0b" }}>
              <div className="stat-icon" style={{ background: "#fef3c7", color: "#d97706" }}>
                <AlertTriangle size={26} />
              </div>
              <div className="stat-info">
                <span className="stat-label">Bảo trì</span>
                <span className="stat-value" style={{ color: "#d97706" }}>
                  {stats.maintenance}
                </span>
                <span className="stat-sub">Tạm ngưng nhận</span>
              </div>
            </div>

            <div className="stat-card" style={{ borderLeft: "4px solid #0284c7" }}>
              <div className="stat-icon" style={{ background: "#e0f2fe", color: "#0284c7" }}>
                <ParkingSquare size={26} />
              </div>
              <div className="stat-info">
                <span className="stat-label">Tổng số ô đỗ</span>
                <span className="stat-value" style={{ color: "#0284c7" }}>
                  {stats.total}
                </span>
                <span className="stat-sub">{floors.length} tầng đỗ xe</span>
              </div>
            </div>

            <div className="stat-card" style={{ borderLeft: "4px solid #8b5cf6" }}>
              <div className="stat-icon" style={{ background: "#f3e8ff", color: "#7c3aed" }}>
                <TrendingUp size={26} />
              </div>
              <div className="stat-info">
                <span className="stat-label">Tỷ lệ lấp đầy</span>
                <span className="stat-value" style={{ color: "#7c3aed" }}>
                  {stats.rate}%
                </span>
                <span className="stat-sub">Công suất bãi xe</span>
              </div>
            </div>
          </div>

          {/* 4. Thanh điều khiển mô phỏng & Chọn tầng */}
          <div className="controls-bar">
            {/* Bộ chuyển tầng */}
            <div className="floor-tabs">
              <span style={{ fontSize: "13px", fontWeight: "700", color: "#475569", marginRight: "4px", display: "flex", alignItems: "center", gap: "4px" }}>
                <Layers size={16} color="#0284c7" />
                Tầng:
              </span>
              {floors.map((floor) => (
                <button
                  key={floor.id}
                  type="button"
                  onClick={() => setCurrentFloorId(floor.id)}
                  className={`floor-tab-btn ${currentFloorId === floor.id ? "active" : ""}`}
                >
                  {floor.name}
                </button>
              ))}
            </div>

            {/* Các nút hành động mô phỏng */}
            <div className="controls-group">
              {activePath.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setActivePath([]);
                    setRouteSummary(null);
                  }}
                  className="btn-sim btn-sim-clear"
                >
                  <RotateCcw size={14} />
                  Xóa đường dẫn
                </button>
              )}
            </div>
          </div>



          {/* 6. Chi tiết ô đỗ khi Click */}
          {selectedSlot && (
            <div className="slot-detail-card">
              <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                <span
                  style={{
                    fontSize: "18px",
                    fontWeight: "800",
                    color: "#0f172a",
                    background: "#f1f5f9",
                    padding: "6px 12px",
                    borderRadius: "8px",
                  }}
                >
                  {selectedSlot.label}
                </span>
                <div>
                  <div style={{ fontSize: "14px", fontWeight: "700", color: "#1e293b" }}>
                    Loại: {selectedSlot.vehicle_type === "car" ? "Ô tô" : "Xe máy"} • Phân khu:{" "}
                    {selectedSlot.zone_code || "A"}
                  </div>
                  <div style={{ fontSize: "12px", color: "#64748b" }}>
                    Trạng thái:{" "}
                    <strong
                      style={{
                        color:
                          selectedSlot.status === "occupied"
                            ? "#ef4444"
                            : selectedSlot.status === "maintenance"
                              ? "#f59e0b"
                              : "#10b981",
                      }}
                    >
                      {selectedSlot.status === "occupied"
                        ? "Có xe (Occupied)"
                        : selectedSlot.status === "maintenance"
                          ? "Bảo trì"
                          : "Trống (Available)"}
                    </strong>
                  </div>
                </div>
              </div>

              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <button
                  type="button"
                  onClick={() => runPathfindingToSlot(selectedSlot, currentFloorId)}
                  style={{
                    background: "#0284c7",
                    color: "#ffffff",
                    border: "none",
                    padding: "6px 14px",
                    borderRadius: "8px",
                    fontSize: "13px",
                    fontWeight: "600",
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "center",
                    gap: "6px",
                  }}
                >
                  <Navigation size={14} />
                  Dẫn đường đến ô này
                </button>

                <button
                  type="button"
                  onClick={() => handleToggleSlotStatus(selectedSlot)}
                  style={{
                    background: "#f8fafc",
                    color: "#334155",
                    border: "1px solid #cbd5e1",
                    padding: "6px 12px",
                    borderRadius: "8px",
                    fontSize: "13px",
                    fontWeight: "600",
                    cursor: "pointer",
                  }}
                >
                  Đổi trạng thái ({selectedSlot.status === "occupied" ? "Thành Trống" : "Thành Có xe"})
                </button>
              </div>
            </div>
          )}

          {/* 7. Canvas vẽ trực tiếp từ Database */}
          {currentFloorData && (
            <LiveMapCanvas
              objects={currentFloorData.objects || []}
              roadCells={currentFloorData.roadCells || []}
              mapSize={currentFloorData.mapSize || { columns: 20, rows: 14 }}
              activePath={activePath}
              currentFloorId={currentFloorId}
              selectedSlot={selectedSlot}
              onSelectSlot={(slot) => {
                if (slot.type === "slot") {
                  setSelectedSlot(slot);
                } else {
                  setSelectedSlot(null);
                }
              }}
            />
          )}
        </>
      )}

      {isFaceCameraOpen && (
        <div
          className="face-camera-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeFaceCamera();
          }}
        >
          <section
            className="face-camera-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="face-camera-title"
          >
            <header className="face-camera-header">
              <div>
                <h2 id="face-camera-title">Nhận diện khuôn mặt</h2>
                <p>Đưa khuôn mặt vào giữa khung hình rồi bấm nhận diện.</p>
              </div>
              <button
                type="button"
                className="face-camera-close"
                onClick={closeFaceCamera}
                aria-label="Đóng camera"
              >
                <X size={20} />
              </button>
            </header>

            {faceRecognitionResult ? (
              <div className="face-recognition-result">
                <img
                  src={faceRecognitionResult.imageUrl}
                  alt="Ảnh vừa được nhận diện"
                />
                <div
                  className={
                    faceRecognitionResult.matched
                      ? "face-recognition-result-text is-matched"
                      : "face-recognition-result-text is-unmatched"
                  }
                >
                  <span>
                    {faceRecognitionResult.matched
                      ? "Đã nhận diện"
                      : "Không nhận diện được"}
                  </span>
                  <h3>
                    {faceRecognitionResult.matched
                      ? faceRecognitionResult.full_name || "Người dùng"
                      : "Vui lòng thử lại"}
                  </h3>
                  {faceRecognitionResult.reason && (
                    <p>{faceRecognitionResult.reason}</p>
                  )}
                  {Number.isFinite(faceRecognitionResult.similarity) && (
                    <small>
                      Điểm tương đồng:{" "}
                      {(faceRecognitionResult.similarity * 100).toFixed(1)}%
                    </small>
                  )}
                </div>
              </div>
            ) : (
              <div className="face-camera-preview">
                {faceCameraError ? (
                  <div className="face-camera-message">{faceCameraError}</div>
                ) : (
                  <>
                    <video
                      ref={videoRef}
                      autoPlay
                      muted
                      playsInline
                      aria-label="Camera nhận diện khuôn mặt"
                    />
                    {!isFaceCameraReady && (
                      <div className="face-camera-message">
                        Đang mở camera...
                      </div>
                    )}
                  </>
                )}
              </div>
            )}

            <footer className="face-camera-actions">
              {faceRecognitionResult && (
                <button
                  type="button"
                  className="face-camera-secondary-button"
                  onClick={() => setFaceRecognitionResult(null)}
                >
                  Quét lại
                </button>
              )}
              {!faceRecognitionResult && (
                <button
                  type="button"
                  className="face-camera-primary-button"
                  onClick={recognizeFaceFromCamera}
                  disabled={!isFaceCameraReady || isFaceRecognizing}
                >
                  {isFaceRecognizing ? "Đang nhận diện..." : "Nhận diện"}
                </button>
              )}
            </footer>
          </section>
        </div>
      )}
    </div>
  );
}
