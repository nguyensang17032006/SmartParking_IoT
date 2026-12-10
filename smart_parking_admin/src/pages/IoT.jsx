
import React, { useEffect, useState } from "react";
import {
    Plus,
    Pencil,
    Trash2,
    Power,
    X,
    Cpu,
    RefreshCw,
} from "lucide-react";

import {
    getAllIoTDevices,
    getAllParkingSlots,
    createIoTDevice,
    updateIoTDevice,
    deleteIoTDevice,
} from "../features/map-editor/service/mapService";

import "../styles/management.css";

const initialForm = {
    device_type: "IR_SENSOR",
    slot_id: "",
    gpio_pin: "",
    is_active: true,
};

const IoT = () => {
    const [devices, setDevices] = useState([]);
    const [slots, setSlots] = useState([]);

    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);

    const [showModal, setShowModal] = useState(false);
    const [editingId, setEditingId] = useState(null);

    const [form, setForm] = useState(initialForm);

    const [message, setMessage] = useState("");
    const [error, setError] = useState("");

    // Lấy danh sách thiết bị và Slot
    const fetchData = async () => {
        try {
            setLoading(true);
            setError("");

            const [deviceData, slotData] = await Promise.all([
                getAllIoTDevices(),
                getAllParkingSlots(),
            ]);

            setDevices(deviceData);
            setSlots(slotData);
        } catch (err) {
            console.error("Error loading IoT devices:", err);
            setError(err.message || "Không thể tải danh sách thiết bị.");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchData();
    }, []);

    // Lấy thông tin Slot từ dữ liệu quan hệ
    const getSlotInfo = (device) => {
        const slot = device.parking_slots;

        if (Array.isArray(slot)) {
            return slot[0] || null;
        }

        return slot || null;
    };

    // Cập nhật form
    const handleChange = (e) => {
        const { name, value, type, checked } = e.target;

        setForm((prev) => ({
            ...prev,
            [name]: type === "checkbox" ? checked : value,
        }));
    };

    // Mở form thêm thiết bị
    const handleAdd = () => {
        setEditingId(null);
        setForm(initialForm);
        setMessage("");
        setError("");
        setShowModal(true);
    };

    // Mở form chỉnh sửa
    const handleEdit = (device) => {
        setEditingId(device.id);

        setForm({
            device_type: device.device_type || "IR_SENSOR",
            slot_id: device.slot_id || "",
            gpio_pin: String(device.gpio_pin ?? ""),
            is_active: Boolean(device.is_active),
        });

        setMessage("");
        setError("");
        setShowModal(true);
    };

    // Đóng modal
    const handleClose = () => {
        if (saving) return;

        setShowModal(false);
        setEditingId(null);
        setForm(initialForm);
        setError("");
    };

    // Thêm hoặc cập nhật thiết bị
    const handleSubmit = async (e) => {
        e.preventDefault();

        try {
            setSaving(true);
            setError("");
            setMessage("");

            if (!form.slot_id) {
                throw new Error("Vui lòng chọn vị trí đỗ xe.");
            }

            if (form.gpio_pin === "") {
                throw new Error("Vui lòng nhập chân GPIO.");
            }

            const gpioPin = Number(form.gpio_pin);

            if (!Number.isInteger(gpioPin) || gpioPin < 0) {
                throw new Error("Chân GPIO phải là số nguyên hợp lệ.");
            }

            const payload = {
                device_type: form.device_type,
                slot_id: form.slot_id,
                gpio_pin: gpioPin,
                is_active: form.is_active,
            };

            if (editingId) {
                await updateIoTDevice(editingId, payload);
                setMessage("Cập nhật thiết bị thành công.");
            } else {
                await createIoTDevice(payload);
                setMessage("Thêm thiết bị thành công.");
            }

            setShowModal(false);
            setEditingId(null);
            setForm(initialForm);

            await fetchData();
        } catch (err) {
            console.error("Error saving IoT device:", err);
            setError(err.message || "Không thể lưu thiết bị.");
        } finally {
            setSaving(false);
        }
    };

    // Bật / tắt thiết bị
    const handleToggleStatus = async (device) => {
        try {
            setError("");
            setMessage("");

            await updateIoTDevice(device.id, {
                is_active: !device.is_active,
            });

            setMessage(
                device.is_active
                    ? "Đã tắt thiết bị."
                    : "Đã kích hoạt thiết bị."
            );

            await fetchData();
        } catch (err) {
            console.error("Error updating device:", err);
            setError(err.message || "Không thể cập nhật trạng thái thiết bị.");
        }
    };

    // Xóa thiết bị
    const handleDelete = async (device) => {
        const confirmed = window.confirm(
            `Bạn có chắc muốn xóa thiết bị "${device.device_code}" không?`
        );

        if (!confirmed) return;

        try {
            setError("");
            setMessage("");

            await deleteIoTDevice(device.id);

            setMessage("Xóa thiết bị thành công.");

            await fetchData();
        } catch (err) {
            console.error("Error deleting device:", err);
            setError(err.message || "Không thể xóa thiết bị.");
        }
    };

    const activeCount = devices.filter(
        (device) => device.is_active
    ).length;

    const inactiveCount = devices.length - activeCount;

    return (
        <div className="management-page">

            {/* HEADER */}
            <div className="management-header">
                <div>
                    <h2>Quản lý thiết bị IoT</h2>
                    <p>
                        Quản lý các thiết bị cảm biến được kết nối
                        với hệ thống bãi đỗ xe.
                    </p>
                </div>

                <div className="management-actions">
                    <button
                        className="btn-secondary"
                        onClick={fetchData}
                        disabled={loading}
                    >
                        <RefreshCw size={15} />
                        Làm mới
                    </button>

                    <button
                        className="btn-primary"
                        onClick={handleAdd}
                    >
                        <Plus size={16} />
                        Thêm thiết bị
                    </button>
                </div>
            </div>

            {/* THÔNG BÁO */}
            {message && (
                <div
                    style={{
                        padding: "12px 16px",
                        borderRadius: "9px",
                        background: "#e8f8f1",
                        color: "#16885a",
                        fontSize: "13px",
                    }}
                >
                    {message}
                </div>
            )}

            {error && (
                <div
                    style={{
                        padding: "12px 16px",
                        borderRadius: "9px",
                        background: "#fee2e2",
                        color: "#b91c1c",
                        fontSize: "13px",
                    }}
                >
                    {error}
                </div>
            )}

            {/* THỐNG KÊ */}
            <div className="management-filter-bar">
                <Cpu size={18} color="#13b99a" />

                <label>
                    Tổng thiết bị: <strong>{devices.length}</strong>
                </label>

                <label>
                    Đang kích hoạt: <strong>{activeCount}</strong>
                </label>

                <label>
                    Đã tắt: <strong>{inactiveCount}</strong>
                </label>
            </div>

            {/* DANH SÁCH THIẾT BỊ */}
            <div className="management-table-container">
                <table className="management-table">
                    <thead>
                        <tr>
                            <th>STT</th>
                            <th>Mã thiết bị</th>
                            <th>Loại thiết bị</th>
                            <th>Vị trí đỗ</th>
                            <th>GPIO</th>
                            <th>Trạng thái</th>
                            <th>Thao tác</th>
                        </tr>
                    </thead>

                    <tbody>
                        {loading ? (
                            <tr>
                                <td colSpan="7" className="table-empty">
                                    Đang tải dữ liệu...
                                </td>
                            </tr>
                        ) : devices.length === 0 ? (
                            <tr>
                                <td colSpan="7" className="table-empty">
                                    <Cpu
                                        size={32}
                                        color="#94a3b8"
                                        style={{ marginBottom: "10px" }}
                                    />
                                    <div>Chưa có thiết bị IoT nào.</div>
                                </td>
                            </tr>
                        ) : (
                            devices.map((device, index) => {
                                const slot = getSlotInfo(device);

                                return (
                                    <tr key={device.id}>
                                        <td>{index + 1}</td>

                                        <td>
                                            <span className="code-badge">
                                                {device.device_code}
                                            </span>
                                        </td>

                                        <td>{device.device_type}</td>

                                        <td>
                                            {slot?.code || "Không xác định"}
                                        </td>

                                        <td>
                                            <span className="code-badge">
                                                GPIO {device.gpio_pin}
                                            </span>
                                        </td>

                                        <td>
                                            <span
                                                className={`status-badge ${device.is_active
                                                    ? "active"
                                                    : "inactive"
                                                    }`}
                                            >
                                                {device.is_active
                                                    ? "Hoạt động"
                                                    : "Đã tắt"}
                                            </span>
                                        </td>

                                        <td>
                                            <div className="table-actions">
                                                <button
                                                    type="button"
                                                    className="btn-icon edit"
                                                    title="Chỉnh sửa"
                                                    onClick={() =>
                                                        handleEdit(device)
                                                    }
                                                >
                                                    <Pencil size={15} />
                                                </button>

                                                <button
                                                    type="button"
                                                    className="btn-icon link"
                                                    title={
                                                        device.is_active
                                                            ? "Tắt thiết bị"
                                                            : "Kích hoạt thiết bị"
                                                    }
                                                    onClick={() =>
                                                        handleToggleStatus(device)
                                                    }
                                                >
                                                    <Power size={15} />
                                                </button>

                                                <button
                                                    type="button"
                                                    className="btn-icon delete"
                                                    title="Xóa thiết bị"
                                                    onClick={() =>
                                                        handleDelete(device)
                                                    }
                                                >
                                                    <Trash2 size={15} />
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                );
                            })
                        )}
                    </tbody>
                </table>
            </div>

            {/* MODAL THÊM / CHỈNH SỬA */}
            {showModal && (
                <div className="modal-overlay">
                    <div className="modal-content">

                        {/* MODAL HEADER */}
                        <div className="modal-header">
                            <h3>
                                {editingId
                                    ? "Chỉnh sửa thiết bị IoT"
                                    : "Thêm thiết bị IoT"}
                            </h3>

                            <button
                                type="button"
                                className="modal-close"
                                onClick={handleClose}
                                disabled={saving}
                            >
                                <X size={20} />
                            </button>
                        </div>

                        {/* MODAL BODY */}
                        <form onSubmit={handleSubmit}>
                            <div className="modal-body">

                                <div className="form-group">
                                    <label>Loại thiết bị</label>

                                    <select
                                        name="device_type"
                                        value={form.device_type}
                                        onChange={handleChange}
                                        required
                                    >
                                        <option value="IR_SENSOR">
                                            IR Sensor
                                        </option>
                                    </select>
                                </div>

                                <div className="form-group">
                                    <label>Vị trí đỗ xe (Slot)</label>

                                    <select
                                        name="slot_id"
                                        value={form.slot_id}
                                        onChange={handleChange}
                                        required
                                    >
                                        <option value="">
                                            -- Chọn vị trí đỗ --
                                        </option>

                                        {slots.map((slot) => (
                                            <option
                                                key={slot.id}
                                                value={slot.id}
                                            >
                                                {slot.code} -{" "}
                                                {slot.vehicle_type ||
                                                    "Chưa xác định"}
                                            </option>
                                        ))}
                                    </select>

                                    {slots.length === 0 && (
                                        <small style={{ color: "#dc2626" }}>
                                            Không có vị trí đỗ đang hoạt động.
                                        </small>
                                    )}
                                </div>

                                <div className="form-group">
                                    <label>Chân GPIO</label>

                                    <input
                                        type="number"
                                        name="gpio_pin"
                                        value={form.gpio_pin}
                                        onChange={handleChange}
                                        placeholder="Ví dụ: 18"
                                        min="0"
                                        step="1"
                                        required
                                    />
                                </div>

                                <div
                                    style={{
                                        display: "flex",
                                        alignItems: "center",
                                        gap: "9px",
                                    }}
                                >
                                    <input
                                        type="checkbox"
                                        id="is_active"
                                        name="is_active"
                                        checked={form.is_active}
                                        onChange={handleChange}
                                    />

                                    <label
                                        htmlFor="is_active"
                                        style={{
                                            fontSize: "13px",
                                            color: "#475569",
                                            fontWeight: 600,
                                        }}
                                    >
                                        Kích hoạt thiết bị
                                    </label>
                                </div>

                                {error && (
                                    <div
                                        style={{
                                            padding: "10px",
                                            borderRadius: "8px",
                                            background: "#fee2e2",
                                            color: "#b91c1c",
                                            fontSize: "13px",
                                        }}
                                    >
                                        {error}
                                    </div>
                                )}
                            </div>

                            {/* MODAL FOOTER */}
                            <div className="modal-footer">
                                <button
                                    type="button"
                                    className="btn-secondary"
                                    onClick={handleClose}
                                    disabled={saving}
                                >
                                    Hủy
                                </button>

                                <button
                                    type="submit"
                                    className="btn-primary"
                                    disabled={saving || slots.length === 0}
                                >
                                    {saving
                                        ? "Đang lưu..."
                                        : editingId
                                            ? "Lưu thay đổi"
                                            : "Thêm thiết bị"}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
};

export default IoT;
