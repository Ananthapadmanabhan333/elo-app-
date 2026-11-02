from __future__ import annotations

import abc
import hashlib
import math
import random
import struct
import uuid
from dataclasses import asdict, dataclass, field
from datetime import datetime, timezone
from typing import Any, Literal

SimulatorScenarioType = Literal[
    "walking",
    "sitting",
    "standing",
    "lying",
    "inactivity",
    "possible_fall",
    "device_offline",
    "battery_alert",
]


def utcnow_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


@dataclass
class RadarPoint3D:
    x_m: float
    y_m: float
    z_m: float
    doppler_mps: float
    snr_db: float


@dataclass
class HardwareCapabilityReport:
    radar_chip: str
    gateway_mcu: str
    radar_freq_ghz: str
    uart_baud_rate: int
    max_points_per_frame: int
    frame_rate_hz: int
    esp32s3_sram_kb: int
    esp32s3_psram_mb: int
    esp32s3_flash_mb: int
    estimated_ram_usage_kb: int
    estimated_uart_bandwidth_kbps: float
    edge_inference_supported: bool
    offline_ring_buffer_capacity_events: int
    is_valid: bool
    validation_notes: list[str] = field(default_factory=list)


class HardwareCapabilityValidator:
    """
    Validates hardware capabilities of the target TI IWRL6432 60GHz mmWave radar
    paired with the ESP32-S3 edge gateway over high-speed UART/SPI.
    """

    TI_IWRL6432_MAGIC_WORD = b"\x02\x01\x04\x03\x06\x05\x08\x07"

    @classmethod
    def validate_hardware_profile(
        cls,
        uart_baud_rate: int = 921600,
        frame_rate_hz: int = 10,
        max_points_per_frame: int = 120,
        esp32s3_sram_kb: int = 512,
        esp32s3_psram_mb: int = 8,
        esp32s3_flash_mb: int = 16,
    ) -> HardwareCapabilityReport:
        notes: list[str] = []
        # Each 3D point in TI TLV 301 is 20 bytes (x, y, z, doppler, snr) + 48 byte header
        bytes_per_frame = 48 + (max_points_per_frame * 20) + 64
        bits_per_sec = bytes_per_frame * 10 * frame_rate_hz  # 8N1 UART = 10 bits/byte
        bandwidth_kbps = round(bits_per_sec / 1000.0, 2)

        # Estimate RAM usage on ESP32-S3: FreeRTOS + Wi-Fi/BLE stack (~210 KB) + mTLS (~65 KB) + Edge AI & ring buffer (~95 KB)
        estimated_ram_kb = 210 + 65 + 95
        uart_ok = bits_per_sec <= (uart_baud_rate * 0.75)
        sram_ok = estimated_ram_kb <= (esp32s3_sram_kb + esp32s3_psram_mb * 1024)
        rate_ok = 1 <= frame_rate_hz <= 20

        if uart_ok:
            notes.append(
                f"UART link budget validated: {bandwidth_kbps} kbps required vs {uart_baud_rate / 1000:.1f} kbps configured."
            )
        else:
            notes.append(
                f"WARNING: UART bandwidth ({bandwidth_kbps} kbps) exceeds 75% safe threshold of {uart_baud_rate} baud."
            )

        if esp32s3_sram_kb >= 512 and esp32s3_psram_mb >= 4:
            notes.append(
                f"ESP32-S3 memory validated: {esp32s3_sram_kb}KB SRAM + {esp32s3_psram_mb}MB Octal PSRAM supports mTLS + quantized edge fall detector."
            )
        else:
            notes.append(
                "WARNING: ESP32-S3 PSRAM < 4MB may constrain local offline ring buffer and TLS 1.3 session cache."
            )

        notes.append(
            "TI IWRL6432 HWA 2.0 handles range-Doppler FFT & CFAR on-chip; ESP32-S3 receives sparse point cloud TLVs."
        )

        offline_capacity = int((esp32s3_flash_mb * 0.25 * 1024 * 1024) // 512)
        is_valid = bool(uart_ok and sram_ok and rate_ok)

        return HardwareCapabilityReport(
            radar_chip="Texas Instruments IWRL6432 (57-64 GHz FMCW mmWave)",
            gateway_mcu="Espressif ESP32-S3 (Dual-Core Xtensa LX7 @ 240MHz)",
            radar_freq_ghz="60.0 - 64.0 GHz",
            uart_baud_rate=uart_baud_rate,
            max_points_per_frame=max_points_per_frame,
            frame_rate_hz=frame_rate_hz,
            esp32s3_sram_kb=esp32s3_sram_kb,
            esp32s3_psram_mb=esp32s3_psram_mb,
            esp32s3_flash_mb=esp32s3_flash_mb,
            estimated_ram_usage_kb=estimated_ram_kb,
            estimated_uart_bandwidth_kbps=bandwidth_kbps,
            edge_inference_supported=True,
            offline_ring_buffer_capacity_events=offline_capacity,
            is_valid=is_valid,
            validation_notes=notes,
        )


@dataclass
class RadarSensorEventPayload:
    event_id: str
    device_id: str
    household_id: str
    room_name: str
    resident_id: str | None
    sequence_number: int
    timestamp_iso: str
    is_simulated: bool
    data_source: Literal["SIMULATED_TI_IWRL6432", "HARDWARE_TI_IWRL6432"]
    scenario_type: SimulatorScenarioType
    # Kinematic features extracted from 60GHz point cloud
    centroid_z_m: float
    vertical_velocity_mps: float
    vertical_accel_mps2: float
    height_drop_ratio: float
    doppler_spread_mps: float
    bbox_aspect_ratio: float
    point_cloud_density: int
    post_impact_motion_index: float
    inactivity_duration_sec: float
    snr_mean_db: float
    missing_frame_ratio: float
    # Vital & device telemetry
    heart_rate_bpm: int
    respiration_rpm: int
    battery_level: int
    signal_rssi_dbm: int
    signal_strength_pct: int
    firmware_version: str
    radar_temp_c: float
    esp32_free_heap_kb: int
    offline_buffered: bool = False
    replayed_from_offline_buffer: bool = False
    point_cloud_sample: list[dict[str, float]] = field(default_factory=list)
    frame_hash: str = ""

    def __post_init__(self) -> None:
        if not self.frame_hash:
            digest_input = (
                f"{self.device_id}:{self.sequence_number}:{self.timestamp_iso}:"
                f"{self.scenario_type}:{self.centroid_z_m:.3f}:{self.vertical_velocity_mps:.3f}"
            )
            self.frame_hash = hashlib.sha256(digest_input.encode("utf-8")).hexdigest()[:24]

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


class RadarSensorAdapter(abc.ABC):
    """Abstract Device Abstraction Layer (DAL) for EPO mmWave radar sensors."""

    @abc.abstractmethod
    def get_adapter_metadata(self) -> dict[str, Any]:
        raise NotImplementedError

    @abc.abstractmethod
    def read_sensor_event(
        self,
        scenario: SimulatorScenarioType = "walking",
        resident_id: str | None = "res-1",
    ) -> RadarSensorEventPayload:
        raise NotImplementedError


class TIIWRL6432HardwareSerialAdapter(RadarSensorAdapter):
    """
    Production Hardware Adapter for physical TI IWRL6432 radar connected via ESP32-S3 UART bridge.
    Parses standard TI MMWAVE-L-SDK binary TLV packets (Magic word 0x0102030405060708).
    """

    MAGIC_WORD = b"\x02\x01\x04\x03\x06\x05\x08\x07"

    def __init__(
        self,
        device_id: str,
        household_id: str,
        room_name: str,
        serial_port: str = "COM4",
        baud_rate: int = 921600,
        firmware_version: str = "v4.9.0-iwrl6432",
    ) -> None:
        self.device_id = device_id
        self.household_id = household_id
        self.room_name = room_name
        self.serial_port = serial_port
        self.baud_rate = baud_rate
        self.firmware_version = firmware_version
        self._sequence = 0

    def get_adapter_metadata(self) -> dict[str, Any]:
        return {
            "adapter_type": "HARDWARE_TI_IWRL6432_UART",
            "is_simulated": False,
            "serial_port": self.serial_port,
            "baud_rate": self.baud_rate,
            "firmware_version": self.firmware_version,
        }

    @classmethod
    def parse_tlv_frame(cls, raw_bytes: bytes) -> list[RadarPoint3D]:
        """
        Parses a raw TI IWRL6432 binary UART packet containing TLV Type 301 (Point Cloud).
        Header format: 8B magic + 32B frame header (version, totalPacketLen, platform, frameNum,
        timeCpuCycles, numDetectedObj, numTLVs, subFrameNum).
        """
        if len(raw_bytes) < 40 or not raw_bytes.startswith(cls.MAGIC_WORD):
            raise ValueError("Invalid TI IWRL6432 UART frame header or missing magic word")

        (
            _version,
            total_packet_len,
            _platform,
            _frame_num,
            _cpu_cycles,
            num_detected_obj,
            num_tlvs,
            _subframe,
        ) = struct.unpack("<IIIIIIII", raw_bytes[8:40])

        if len(raw_bytes) < total_packet_len:
            raise ValueError(f"Truncated TI TLV frame: expected {total_packet_len} bytes, got {len(raw_bytes)}")

        offset = 40
        points: list[RadarPoint3D] = []
        for _ in range(num_tlvs):
            if offset + 8 > len(raw_bytes):
                break
            tlv_type, tlv_len = struct.unpack("<II", raw_bytes[offset : offset + 8])
            offset += 8
            if tlv_type == 301:  # Point cloud cartesian + doppler + snr (5 floats = 20 bytes/point)
                count = min(num_detected_obj, tlv_len // 20)
                for p_idx in range(count):
                    p_off = offset + p_idx * 20
                    x_m, y_m, z_m, doppler, snr = struct.unpack("<fffff", raw_bytes[p_off : p_off + 20])
                    points.append(
                        RadarPoint3D(
                            x_m=round(x_m, 3),
                            y_m=round(y_m, 3),
                            z_m=round(z_m, 3),
                            doppler_mps=round(doppler, 3),
                            snr_db=round(snr, 2),
                        )
                    )
            offset += tlv_len
        return points

    @classmethod
    def encode_test_tlv_frame(cls, points: list[RadarPoint3D], frame_num: int = 1) -> bytes:
        """Helper to build a binary TI IWRL6432 TLV packet for hardware parser testing."""
        tlv_payload = b"".join(
            struct.pack("<fffff", p.x_m, p.y_m, p.z_m, p.doppler_mps, p.snr_db) for p in points
        )
        tlv_header = struct.pack("<II", 301, len(tlv_payload))
        total_len = 40 + 8 + len(tlv_payload)
        frame_header = struct.pack(
            "<IIIIIIII",
            0x05040001,  # SDK 5.4.0.1
            total_len,
            0x06432,     # TI IWRL6432 platform ID
            frame_num,
            120000,
            len(points),
            1,
            0,
        )
        return cls.MAGIC_WORD + frame_header + tlv_header + tlv_payload

    def read_sensor_event(
        self,
        scenario: SimulatorScenarioType = "walking",
        resident_id: str | None = "res-1",
    ) -> RadarSensorEventPayload:
        raise RuntimeError(
            f"Physical TI IWRL6432 sensor not attached on {self.serial_port}. "
            "Use SimulatedIWRL6432RadarAdapter until physical hardware is connected."
        )


class SimulatedIWRL6432RadarAdapter(RadarSensorAdapter):
    """
    Clearly labelled simulator for the TI IWRL6432 60GHz mmWave radar + ESP32-S3 gateway.
    Generates realistic 3D point clouds and kinematic signatures for:
      - walking
      - sitting
      - standing
      - lying
      - inactivity
      - possible_fall
      - device_offline
      - battery_alert
    NEVER marks simulated readings as real hardware data (is_simulated=True always).
    """

    SCENARIO_PROFILES: dict[SimulatorScenarioType, dict[str, Any]] = {
        "walking": {
            "centroid_z_m": (1.28, 0.06),
            "vertical_velocity_mps": (-0.05, 0.14),
            "vertical_accel_mps2": (0.15, 0.45),
            "height_drop_ratio": (0.97, 0.03),
            "doppler_spread_mps": (1.15, 0.22),
            "bbox_aspect_ratio": (0.42, 0.06),
            "point_cloud_density": (145, 22),
            "post_impact_motion_index": (0.82, 0.10),
            "inactivity_duration_sec": (0.0, 2.0),
            "snr_mean_db": (19.5, 2.0),
            "heart_rate_bpm": (78, 5),
            "respiration_rpm": (17, 2),
        },
        "sitting": {
            "centroid_z_m": (0.78, 0.05),
            "vertical_velocity_mps": (-0.08, 0.08),
            "vertical_accel_mps2": (0.10, 0.25),
            "height_drop_ratio": (0.64, 0.04),
            "doppler_spread_mps": (0.24, 0.08),
            "bbox_aspect_ratio": (0.76, 0.08),
            "point_cloud_density": (118, 16),
            "post_impact_motion_index": (0.35, 0.08),
            "inactivity_duration_sec": (180.0, 45.0),
            "snr_mean_db": (18.2, 1.8),
            "heart_rate_bpm": (71, 4),
            "respiration_rpm": (15, 2),
        },
        "standing": {
            "centroid_z_m": (1.32, 0.05),
            "vertical_velocity_mps": (0.01, 0.06),
            "vertical_accel_mps2": (0.08, 0.20),
            "height_drop_ratio": (0.99, 0.02),
            "doppler_spread_mps": (0.31, 0.09),
            "bbox_aspect_ratio": (0.38, 0.05),
            "point_cloud_density": (132, 18),
            "post_impact_motion_index": (0.48, 0.09),
            "inactivity_duration_sec": (25.0, 10.0),
            "snr_mean_db": (19.0, 1.9),
            "heart_rate_bpm": (74, 4),
            "respiration_rpm": (16, 2),
        },
        "lying": {
            "centroid_z_m": (0.38, 0.05),
            "vertical_velocity_mps": (-0.12, 0.09),
            "vertical_accel_mps2": (0.22, 0.30),
            "height_drop_ratio": (0.34, 0.05),
            "doppler_spread_mps": (0.18, 0.06),
            "bbox_aspect_ratio": (1.85, 0.22),
            "point_cloud_density": (104, 15),
            "post_impact_motion_index": (0.28, 0.07),
            "inactivity_duration_sec": (420.0, 90.0),
            "snr_mean_db": (16.8, 1.8),
            "heart_rate_bpm": (64, 3),
            "respiration_rpm": (13, 1),
        },
        "inactivity": {
            "centroid_z_m": (0.72, 0.06),
            "vertical_velocity_mps": (0.00, 0.02),
            "vertical_accel_mps2": (0.02, 0.05),
            "height_drop_ratio": (0.58, 0.05),
            "doppler_spread_mps": (0.04, 0.02),
            "bbox_aspect_ratio": (0.88, 0.10),
            "point_cloud_density": (86, 12),
            "post_impact_motion_index": (0.03, 0.02),
            "inactivity_duration_sec": (2400.0, 300.0),  # 40 mins stationary
            "snr_mean_db": (16.0, 1.5),
            "heart_rate_bpm": (62, 3),
            "respiration_rpm": (12, 1),
        },
        "possible_fall": {
            "centroid_z_m": (0.21, 0.04),
            "vertical_velocity_mps": (-2.35, 0.28),
            "vertical_accel_mps2": (-8.40, 1.15),
            "height_drop_ratio": (0.16, 0.04),
            "doppler_spread_mps": (2.45, 0.35),
            "bbox_aspect_ratio": (2.65, 0.30),
            "point_cloud_density": (162, 24),
            "post_impact_motion_index": (0.04, 0.03),
            "inactivity_duration_sec": (22.0, 6.0),
            "snr_mean_db": (20.4, 2.1),
            "heart_rate_bpm": (98, 7),
            "respiration_rpm": (23, 3),
        },
        "device_offline": {
            "centroid_z_m": (0.0, 0.0),
            "vertical_velocity_mps": (0.0, 0.0),
            "vertical_accel_mps2": (0.0, 0.0),
            "height_drop_ratio": (1.0, 0.0),
            "doppler_spread_mps": (0.0, 0.0),
            "bbox_aspect_ratio": (1.0, 0.0),
            "point_cloud_density": (0, 0),
            "post_impact_motion_index": (0.0, 0.0),
            "inactivity_duration_sec": (0.0, 0.0),
            "snr_mean_db": (0.0, 0.0),
            "heart_rate_bpm": (70, 2),
            "respiration_rpm": (15, 1),
        },
        "battery_alert": {
            "centroid_z_m": (1.26, 0.05),
            "vertical_velocity_mps": (-0.03, 0.08),
            "vertical_accel_mps2": (0.12, 0.20),
            "height_drop_ratio": (0.96, 0.03),
            "doppler_spread_mps": (0.45, 0.12),
            "bbox_aspect_ratio": (0.44, 0.05),
            "point_cloud_density": (124, 15),
            "post_impact_motion_index": (0.52, 0.10),
            "inactivity_duration_sec": (12.0, 4.0),
            "snr_mean_db": (15.2, 1.6),
            "heart_rate_bpm": (75, 4),
            "respiration_rpm": (16, 2),
        },
    }

    def __init__(
        self,
        device_id: str = "dev-1",
        household_id: str = "hh-trivandrum",
        room_name: str = "Master Bedroom",
        firmware_version: str = "v4.8.2",
        seed: int | None = None,
    ) -> None:
        self.device_id = device_id
        self.household_id = household_id
        self.room_name = room_name
        self.firmware_version = firmware_version
        self._rng = random.Random(seed)
        self._sequence = 1000

    def get_adapter_metadata(self) -> dict[str, Any]:
        return {
            "adapter_type": "SIMULATED_TI_IWRL6432_ADAPTER",
            "is_simulated": True,
            "data_source": "SIMULATED_TI_IWRL6432",
            "hardware_target": "TI IWRL6432 60GHz mmWave + ESP32-S3 Gateway",
            "firmware_version": self.firmware_version,
            "SupportedScenarios": list(self.SCENARIO_PROFILES.keys()),
        }

    def _sample(self, mean_std: tuple[float, float], low: float | None = None, high: float | None = None) -> float:
        mean, std = mean_std
        val = self._rng.gauss(mean, std) if std > 0 else mean
        if low is not None:
            val = max(low, val)
        if high is not None:
            val = min(high, val)
        return round(val, 4)

    def _generate_point_cloud_sample(
        self, centroid_z: float, velocity_z: float, density: int, snr_mean: float
    ) -> list[dict[str, float]]:
        sample_count = min(16, max(0, density // 8))
        points: list[dict[str, float]] = []
        for i in range(sample_count):
            angle = (2 * math.pi * i) / max(1, sample_count)
            points.append(
                {
                    "x_m": round(0.22 * math.cos(angle) + self._rng.uniform(-0.05, 0.05), 3),
                    "y_m": round(1.85 + 0.22 * math.sin(angle) + self._rng.uniform(-0.05, 0.05), 3),
                    "z_m": round(max(0.05, centroid_z + self._rng.uniform(-0.18, 0.18)), 3),
                    "doppler_mps": round(velocity_z + self._rng.uniform(-0.25, 0.25), 3),
                    "snr_db": round(max(3.0, snr_mean + self._rng.uniform(-2.5, 2.5)), 2),
                }
            )
        return points

    def read_sensor_event(
        self,
        scenario: SimulatorScenarioType = "walking",
        resident_id: str | None = "res-1",
    ) -> RadarSensorEventPayload:
        self._sequence += 1
        profile = self.SCENARIO_PROFILES[scenario]

        centroid_z = self._sample(profile["centroid_z_m"], low=0.0, high=2.2)
        vel_z = self._sample(profile["vertical_velocity_mps"], low=-4.5, high=2.0)
        acc_z = self._sample(profile["vertical_accel_mps2"], low=-15.0, high=5.0)
        drop_ratio = self._sample(profile["height_drop_ratio"], low=0.05, high=1.15)
        doppler_spread = self._sample(profile["doppler_spread_mps"], low=0.0, high=4.0)
        aspect_ratio = self._sample(profile["bbox_aspect_ratio"], low=0.2, high=4.0)
        density = int(self._sample(profile["point_cloud_density"], low=0, high=250))
        post_motion = self._sample(profile["post_impact_motion_index"], low=0.0, high=1.5)
        inactivity_sec = self._sample(profile["inactivity_duration_sec"], low=0.0, high=7200.0)
        snr_db = self._sample(profile["snr_mean_db"], low=0.0, high=35.0)

        battery_lvl = 14 if scenario == "battery_alert" else 96
        signal_pct = 0 if scenario == "device_offline" else 94
        rssi_dbm = -95 if scenario == "device_offline" else -52

        return RadarSensorEventPayload(
            event_id=f"SIM-EVT-{uuid.uuid4().hex[:10].upper()}",
            device_id=self.device_id,
            household_id=self.household_id,
            room_name=self.room_name,
            resident_id=resident_id,
            sequence_number=self._sequence,
            timestamp_iso=utcnow_iso(),
            is_simulated=True,
            data_source="SIMULATED_TI_IWRL6432",
            scenario_type=scenario,
            centroid_z_m=centroid_z,
            vertical_velocity_mps=vel_z,
            vertical_accel_mps2=acc_z,
            height_drop_ratio=drop_ratio,
            doppler_spread_mps=doppler_spread,
            bbox_aspect_ratio=aspect_ratio,
            point_cloud_density=density,
            post_impact_motion_index=post_motion,
            inactivity_duration_sec=inactivity_sec,
            snr_mean_db=snr_db,
            missing_frame_ratio=1.0 if scenario == "device_offline" else 0.0,
            heart_rate_bpm=int(self._sample(profile["heart_rate_bpm"], low=45, high=160)),
            respiration_rpm=int(self._sample(profile["respiration_rpm"], low=8, high=40)),
            battery_level=battery_lvl,
            signal_rssi_dbm=rssi_dbm,
            signal_strength_pct=signal_pct,
            firmware_version=self.firmware_version,
            radar_temp_c=round(self._rng.uniform(36.2, 41.8), 1),
            esp32_free_heap_kb=int(self._rng.uniform(248, 312)),
            point_cloud_sample=self._generate_point_cloud_sample(centroid_z, vel_z, density, snr_db),
        )
