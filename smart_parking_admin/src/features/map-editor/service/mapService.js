import { supabase } from "../../../lib/supabaseClient";

// Lấy tất cả cơ sở
export async function getCampuses() {
    const { data, error } = await supabase
        .from("campuses")
        .select("id, code, name, address")
        .order("code");

    if (error) throw error;

    return data ?? [];
}

// Thêm cơ sở mới
export async function createCampus({ code, name, address }) {
    const { data, error } = await supabase
        .from("campuses")
        .insert([{ code, name, address }])
        .select()
        .single();

    if (error) throw error;
    return data;
}

// Cập nhật cơ sở
export async function updateCampus(id, { code, name, address }) {
    const { data, error } = await supabase
        .from("campuses")
        .update({ code, name, address })
        .eq("id", id)
        .select()
        .single();

    if (error) throw error;
    return data;
}

// Xóa cơ sở
export async function deleteCampus(id) {
    const { error } = await supabase
        .from("campuses")
        .delete()
        .eq("id", id);

    if (error) throw error;
    return true;
}

// ====================================
// PARKING LOTS (BÃI XE)
// ====================================

// Lấy danh sách bãi xe (toàn bộ hoặc theo cơ sở)
export async function getParkingLots(campusId = null) {
    let query = supabase
        .from("parking_lots")
        .select("id, campus_id, name, status")
        .order("name");

    if (campusId) {
        query = query.eq("campus_id", campusId);
    }

    const { data, error } = await query;
    if (error) throw error;

    return data ?? [];
}

export async function getAllParkingSlots() {
    // Lấy danh sách slot đã được gán thiết bị IoT
    const { data: devices, error: deviceError } = await supabase
        .from("iot_devices")
        .select("slot_id");

    if (deviceError) throw deviceError;

    const usedSlotIds = (devices ?? [])
        .map(device => device.slot_id)
        .filter(Boolean);

    // Lấy những slot chưa được gán thiết bị
    let query = supabase
        .from("parking_slots")
        .select("id, code, vehicle_type, status, is_active, zone_id")
        .eq("is_active", true)
        .order("code", { ascending: true });

    if (usedSlotIds.length > 0) {
        query = query.not("id", "in", `(${usedSlotIds.join(",")})`);
    }

    const { data, error } = await query;

    if (error) throw error;

    return data ?? [];
}

// Thêm bãi xe mới
export async function createParkingLot({ campus_id, name, status = "active" }) {
    const { data, error } = await supabase
        .from("parking_lots")
        .insert([{ campus_id, name, status }])
        .select()
        .single();

    if (error) throw error;
    return data;
}

// Cập nhật bãi xe
export async function updateParkingLot(id, { campus_id, name, status }) {
    const { data, error } = await supabase
        .from("parking_lots")
        .update({ campus_id, name, status })
        .eq("id", id)
        .select()
        .single();

    if (error) throw error;
    return data;
}

// Xóa bãi xe
export async function deleteParkingLot(id) {
    const { error } = await supabase
        .from("parking_lots")
        .delete()
        .eq("id", id);

    if (error) throw error;
    return true;
}

// ====================================
// PARKING FLOORS (TẦNG)
// ====================================

// Lấy danh sách tầng của một bãi xe
export async function getParkingFloors(lotId) {
    const { data, error } = await supabase
        .from("parking_floors")
        .select("id, lot_id, code, name, level_number")
        .eq("lot_id", lotId)
        .order("level_number");

    if (error) throw error;

    return data ?? [];
}

// Thêm một tầng
export async function createParkingFloor(
    lotId,
    code,
    name,
    levelNumber
) {
    const { data, error } = await supabase
        .from("parking_floors")
        .insert({
            lot_id: lotId,
            code,
            name,
            level_number: levelNumber,
        })
        .select()
        .single();

    if (error) throw error;

    return data;
}

// Cập nhật tầng
export async function updateParkingFloor(id, { code, name, level_number }) {
    const { data, error } = await supabase
        .from("parking_floors")
        .update({ code, name, level_number })
        .eq("id", id)
        .select()
        .single();

    if (error) throw error;
    return data;
}

// Xóa tầng
export async function deleteParkingFloor(id) {
    const { error } = await supabase
        .from("parking_floors")
        .delete()
        .eq("id", id);

    if (error) throw error;
    return true;
}

function normalizeDeviceType(device_type) {
    const raw = String(device_type ?? "IR_SENSOR").trim().toUpperCase();
    if (!raw || raw === "IR") {
        return "IR_SENSOR";
    }
    return raw;
}

function getCodePrefix(device_type) {
    const normalized = normalizeDeviceType(device_type);
    if (normalized === "IR_SENSOR") {
        return "IR";
    }
    return normalized.split("_")[0];
}

export async function getAllIoTDevices() {
    const { data, error } = await supabase
        .from("iot_devices")
        .select(`
            *,
            parking_slots (
                id,
                code,
                vehicle_type,
                status,
                is_active,
                zone_id
            )
        `)
        .order("created_at", { ascending: false });

    if (error) throw error;
    return data ?? [];
}

async function getSlotById(slot_id) {
    if (!slot_id) {
        throw new Error("slot_id is required");
    }

    const { data, error } = await supabase
        .from("parking_slots")
        .select("*")
        .eq("id", slot_id)
        .single();

    if (error) throw error;
    return data;
}

export async function getAutoCodeForDevice(slot_id, device_type = "IR_SENSOR") {
    try {
        if (!slot_id) {
            throw new Error("slot_id is required");
        }

        const slot = await getSlotById(slot_id);
        if (!slot) {
            throw new Error("Slot not found");
        }

        const prefix = getCodePrefix(device_type);
        const slotCode = slot.code ?? slot.id;

        return `${prefix}_${slotCode}`;
    } catch (error) {
        console.error("Error generating device_code:", error);
        throw error;
    }
}

export async function getIoTDeviceById(id) {
    if (!id) {
        throw new Error("Device id is required");
    }

    const { data, error } = await supabase
        .from("iot_devices")
        .select(`
            *,
            parking_slots (
                id,
                code,
                vehicle_type,
                status,
                is_active,
                zone_id
            )
        `)
        .eq("id", id)
        .single();

    if (error) throw error;
    return data;
}

export async function createIoTDevice({
    device_type = "IR_SENSOR",
    slot_id,
    gpio_pin,
    is_active = true,
}) {
    if (!slot_id) {
        throw new Error("slot_id is required");
    }

    const parsedPin = Number(gpio_pin);
    if (!Number.isInteger(parsedPin)) {
        throw new Error("gpio_pin must be a valid integer");
    }

    const normalizedType = normalizeDeviceType(device_type);
    const device_code = await getAutoCodeForDevice(slot_id, normalizedType);

    const { data, error } = await supabase
        .from("iot_devices")
        .insert([
            {
                device_code,
                device_type: normalizedType,
                slot_id,
                gpio_pin: parsedPin,
                is_active: Boolean(is_active),
            },
        ])
        .select()
        .single();

    if (error) throw error;
    return data;
}

export async function updateIoTDevice(id, payload = {}) {
    if (!id) {
        throw new Error("Device id is required");
    }

    const existing = await getIoTDeviceById(id);

    const nextDeviceType =
        payload.device_type !== undefined
            ? normalizeDeviceType(payload.device_type)
            : existing.device_type;

    const nextSlotId =
        payload.slot_id !== undefined ? payload.slot_id : existing.slot_id;

    const nextGpioPin =
        payload.gpio_pin !== undefined ? Number(payload.gpio_pin) : existing.gpio_pin;

    if (!Number.isInteger(nextGpioPin)) {
        throw new Error("gpio_pin must be a valid integer");
    }

    const nextIsActive =
        payload.is_active !== undefined
            ? Boolean(payload.is_active)
            : Boolean(existing.is_active);

    const shouldRegenerateCode =
        payload.device_type !== undefined || payload.slot_id !== undefined;

    const nextDeviceCode = shouldRegenerateCode
        ? await getAutoCodeForDevice(nextSlotId, nextDeviceType)
        : existing.device_code;

    const { data, error } = await supabase
        .from("iot_devices")
        .update({
            device_code: nextDeviceCode,
            device_type: nextDeviceType,
            slot_id: nextSlotId,
            gpio_pin: nextGpioPin,
            is_active: nextIsActive,
        })
        .eq("id", id)
        .select()
        .single();

    if (error) throw error;
    return data;
}

export async function deleteIoTDevice(id) {
    if (!id) {
        throw new Error("Device id is required");
    }

    const { error } = await supabase
        .from("iot_devices")
        .delete()
        .eq("id", id);

    if (error) throw error;
    return true;
}