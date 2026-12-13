import React, { useState } from 'react';
import {
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  ALL_MOBILE_SCREENS,
  MobileScreenId,
  useMobileEpoStore,
} from '../store/useMobileEpoStore';

export function EpoCaregiverMobileAppView() {
  const {
    activeScreen,
    navigateScreen,
    currentUser,
    householdName,
    regionCode,
    selectedResidentId,
    residents,
    devices,
    fallEvents,
    emergencyAlerts,
    activityHistory,
    caregivers,
    notifications,
    caregiverShiftNotes,
    lastPushBanner,
    activeDeepLinkUri,
    isOfflineMode,
    lastCachedTimestamp,
    offlineActionQueue,
    activePlanId,
    lastCheckoutSession,
    accessibilityLargeText,
    accessibilityHighContrast,
    biometricUnlockEnabled,
    loginWithBackend,
    registerAccount,
    createHouseholdOnMobile,
    pairRadarDeviceOnMobile,
    selectResident,
    acknowledgeFallAlert,
    confirmEmergencyOnMobile,
    escalateEmergencyOnMobile,
    postCaregiverShiftNote,
    handleDeepLink,
    simulateEmergencyPushNotification,
    toggleOfflineModeAndSync,
    startSandboxPaymentCheckout,
    toggleAccessibilitySetting,
  } = useMobileEpoStore();

  const [loginEmail, setLoginEmail] = useState('');
  const [loginPass, setLoginPass] = useState('');
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [hhNameInput, setHhNameInput] = useState('');
  const [hhCityInput, setHhCityInput] = useState('');
  const [pairSerial, setPairSerial] = useState('');
  const [pairRoom, setPairRoom] = useState('Bedroom 1');
  const [shiftNoteInput, setShiftNoteInput] = useState('');

  const selectedResident =
    residents.find((r) => r.id === selectedResidentId) ?? residents[0];

  const baseFontScale = accessibilityLargeText ? 1.18 : 1.0;

  return (
    <View
      style={[
        styles.container,
        accessibilityHighContrast && { backgroundColor: '#041A13' },
      ]}
      accessible={true}
      accessibilityLabel={`EPO Caregiver Mobile Application (${Platform.OS})`}
    >
      {/* Top Status & Push Notification Deep-Link Banner */}
      <View style={styles.topHeader}>
        <View style={styles.headerRow}>
          <View>
            <Text style={[styles.brandTitle, { fontSize: 18 * baseFontScale }]}>
              EPO® Caregiver Mobile ({Platform.OS === 'ios' ? 'iOS' : 'Android'})
            </Text>
            <Text style={styles.brandSub}>{householdName}</Text>
          </View>

          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Toggle Offline Mode and Sync Queue"
            accessibilityHint="Switches between live cloud sync and offline-friendly cached history"
            onPress={() => toggleOfflineModeAndSync()}
            style={[
              styles.statusPill,
              isOfflineMode ? styles.statusOffline : styles.statusOnline,
            ]}
          >
            <Text style={styles.statusPillText}>
              {isOfflineMode
                ? `OFFLINE (${offlineActionQueue.length} Queued)`
                : 'LIVE SYNC'}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Resident Switcher Bar */}
        <View style={styles.residentSwitcherRow}>
          <Text style={styles.switcherLabel}>Active Resident:</Text>
          {residents.map((r) => (
            <TouchableOpacity
              key={r.id}
              accessibilityRole="button"
              accessibilityLabel={`Switch to resident ${r.name}`}
              onPress={() => selectResident(r.id)}
              style={[
                styles.residentChip,
                selectedResidentId === r.id && styles.residentChipActive,
              ]}
            >
              <Text
                style={[
                  styles.residentChipText,
                  selectedResidentId === r.id && styles.residentChipTextActive,
                ]}
              >
                {r.name} ({r.posture})
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {/* Push Notification / Deep Link Alert Banner */}
      {lastPushBanner && (
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={`Emergency Push Notification: ${lastPushBanner.title}`}
          accessibilityHint="Tap to open deep link directly to the Emergency Response screen"
          onPress={() => handleDeepLink(lastPushBanner.deepLinkUri)}
          style={styles.pushBanner}
        >
          <Text style={styles.pushBannerTitle}>{lastPushBanner.title}</Text>
          <Text style={styles.pushBannerBody}>
            {lastPushBanner.body} ({lastPushBanner.deepLinkUri})
          </Text>
        </TouchableOpacity>
      )}

      {/* Horizontal 18-Screen Navigator Strip */}
      <View style={styles.screenSelectorStrip}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          {ALL_MOBILE_SCREENS.map((scr) => {
            const active = activeScreen === scr.id;
            return (
              <TouchableOpacity
                key={scr.id}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                accessibilityLabel={`Screen ${scr.number}: ${scr.title}`}
                onPress={() => navigateScreen(scr.id)}
                style={[styles.screenTab, active && styles.screenTabActive]}
              >
                <Text
                  style={[
                    styles.screenTabText,
                    active && styles.screenTabTextActive,
                  ]}
                >
                  {scr.number}. {scr.title}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {/* Main Screen Body */}
      <ScrollView style={styles.contentScroll} contentContainerStyle={styles.contentInner}>
        {/* 1. SPLASH SCREEN */}
        {activeScreen === '1_Splash' && (
          <View style={styles.cardHero}>
            <Text style={styles.heroBadge}>EPO® INTELLIGENT ELDERLY CARE</Text>
            <Text style={[styles.heroTitle, { fontSize: 24 * baseFontScale }]}>
              60GHz Contactless Radar Caregiver Companion
            </Text>
            <Text style={styles.heroSubtitle}>
              Privacy-first fall detection, vital telemetry, and instant emergency response for India &amp; the European Union.
            </Text>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Continue to Onboarding"
              style={styles.primaryBtn}
              onPress={() => navigateScreen('2_Onboarding')}
            >
              <Text style={styles.primaryBtnText}>Get Started → Onboarding</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* 2. ONBOARDING */}
        {activeScreen === '2_Onboarding' && (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>2. Caregiver Onboarding</Text>
            <Text style={styles.bodyText}>
              • Zero cameras or wearables: TI IWRL6432 60GHz mmWave radar preserves 100% bathroom &amp; bedroom privacy.
            </Text>
            <Text style={styles.bodyText}>
              • Autonomous ESP32-S3 Edge Fall Detection continues locally even during internet outages.
            </Text>
            <Text style={styles.bodyText}>
              • Instant Push, SMS, Voice Call, and 108 (India) / 112 (EU) emergency escalation.
            </Text>
            <View style={styles.rowBtns}>
              <TouchableOpacity
                accessibilityRole="button"
                style={styles.primaryBtn}
                onPress={() => navigateScreen('3_Login')}
              >
                <Text style={styles.primaryBtnText}>Sign In</Text>
              </TouchableOpacity>
              <TouchableOpacity
                accessibilityRole="button"
                style={styles.secondaryBtn}
                onPress={() => navigateScreen('4_Registration')}
              >
                <Text style={styles.secondaryBtnText}>Create Account</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* 3. LOGIN */}
        {activeScreen === '3_Login' && (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>3. Secure Caregiver Login (Cognito + Biometrics)</Text>
            <TextInput
              accessibilityLabel="Email address"
              style={styles.input}
              value={loginEmail}
              onChangeText={setLoginEmail}
              placeholder="Caregiver Email"
            />
            <TextInput
              accessibilityLabel="Password"
              style={styles.input}
              value={loginPass}
              onChangeText={setLoginPass}
              secureTextEntry
              placeholder="Password"
            />
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Sign in to EPO Caregiver"
              style={styles.primaryBtn}
              onPress={() => loginWithBackend(loginEmail, loginPass)}
            >
              <Text style={styles.primaryBtnText}>Authenticate &amp; Sync Household</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* 4. REGISTRATION */}
        {activeScreen === '4_Registration' && (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>4. Caregiver &amp; Family Registration</Text>
            <TextInput
              style={styles.input}
              value={regName}
              onChangeText={setRegName}
              placeholder="Full Name"
            />
            <TextInput
              style={styles.input}
              value={regEmail}
              onChangeText={setRegEmail}
              placeholder="Email Address"
            />
            <TextInput
              style={styles.input}
              value={regPhone}
              onChangeText={setRegPhone}
              placeholder="Mobile Number (+91 / +49)"
            />
            <TouchableOpacity
              accessibilityRole="button"
              style={styles.primaryBtn}
              onPress={() => registerAccount(regName, regEmail, regPhone, hhNameInput)}
            >
              <Text style={styles.primaryBtnText}>Register &amp; Continue to Household Setup</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* 5. HOUSEHOLD CREATION */}
        {activeScreen === '5_HouseholdCreation' && (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>5. Household Creation (India / EU Compliance)</Text>
            <TextInput
              style={styles.input}
              value={hhNameInput}
              onChangeText={setHhNameInput}
              placeholder="Household Name"
            />
            <TextInput
              style={styles.input}
              value={hhCityInput}
              onChangeText={setHhCityInput}
              placeholder="City (e.g., Trivandrum, Kochi, Munich)"
            />
            <View style={styles.rowBtns}>
              <TouchableOpacity
                accessibilityRole="button"
                style={styles.primaryBtn}
                onPress={() => createHouseholdOnMobile(hhNameInput, hhCityInput, 'IN')}
              >
                <Text style={styles.primaryBtnText}>Create in India (108 / DPDP)</Text>
              </TouchableOpacity>
              <TouchableOpacity
                accessibilityRole="button"
                style={styles.secondaryBtn}
                onPress={() => createHouseholdOnMobile(hhNameInput, hhCityInput, 'EU')}
              >
                <Text style={styles.secondaryBtnText}>Create in EU (112 / GDPR)</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* 6. DEVICE PAIRING */}
        {activeScreen === '6_DevicePairing' && (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>
              6. BLE &amp; Wi-Fi Device Pairing (TI IWRL6432 + ESP32-S3)
            </Text>
            <Text style={styles.bodyText}>
              Scanning BLE advertisement for ESP32-S3 gateway and provisioning AWS IoT Core X.509 certificate...
            </Text>
            <TextInput
              style={styles.input}
              value={pairSerial}
              onChangeText={setPairSerial}
              placeholder="Radar Serial Number"
            />
            <TextInput
              style={styles.input}
              value={pairRoom}
              onChangeText={setPairRoom}
              placeholder="Room Assignment"
            />
            <TouchableOpacity
              accessibilityRole="button"
              style={styles.primaryBtn}
              onPress={() => pairRadarDeviceOnMobile(pairSerial, pairRoom)}
            >
              <Text style={styles.primaryBtnText}>Pair Sensor &amp; Verify 60GHz Calibration</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* 7. HOME DASHBOARD */}
        {activeScreen === '7_HomeDashboard' && (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>7. Caregiver Home Dashboard</Text>
            {selectedResident ? (
              <>
                <Text style={styles.bodyText}>
                  Active Resident: {selectedResident.name} • Room: {selectedResident.room} • Posture: {selectedResident.posture}
                </Text>
                <Text style={styles.bodyText}>
                  Vitals: {selectedResident.heartRate} bpm Heart Rate • {selectedResident.respirationRate} rpm Respiration • Stationary: {selectedResident.inactivityMinutes}m
                </Text>
              </>
            ) : (
              <Text style={styles.bodyText}>
                No residents registered yet. Sign in or pair your household sensors to begin monitoring.
              </Text>
            )}
            <View style={styles.rowBtns}>
              <TouchableOpacity
                accessibilityRole="button"
                style={styles.dangerBtn}
                onPress={() => simulateEmergencyPushNotification()}
              >
                <Text style={styles.primaryBtnText}>Simulate Fall Push &amp; Deep Link</Text>
              </TouchableOpacity>
              <TouchableOpacity
                accessibilityRole="button"
                style={styles.primaryBtn}
                onPress={() => navigateScreen('9_LiveMonitoring')}
              >
                <Text style={styles.primaryBtnText}>Open Live Radar Map</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* 8. RESIDENT PROFILES */}
        {activeScreen === '8_ResidentProfiles' && (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>8. Resident Profiles &amp; Switching</Text>
            {residents.map((res) => (
              <View key={res.id} style={styles.itemRow}>
                <Text style={styles.itemTitle}>
                  {res.name} (Age {res.age}) — {res.posture} in {res.room}
                </Text>
                <Text style={styles.bodyText}>
                  HR: {res.heartRate} bpm • Resp: {res.respirationRate} rpm • Risk: {res.riskLevel}
                </Text>
              </View>
            ))}
          </View>
        )}

        {/* 9. LIVE MONITORING */}
        {activeScreen === '9_LiveMonitoring' && (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>9. Live 60GHz Radar Room Monitoring</Text>
            <Text style={styles.bodyText}>
              {selectedResident
                ? `Streaming live WebSocket telemetry for ${selectedResident.name} in ${selectedResident.room}.`
                : 'No active resident selected. Add residents and pair devices to view live telemetry.'}
            </Text>
            {devices.map((d) => (
              <View key={d.id} style={styles.itemRow}>
                <Text style={styles.itemTitle}>
                  {d.name} ({d.room}) — {d.status}
                </Text>
                <Text style={styles.bodyText}>
                  Signal: {d.signalStrength}% • Battery Backup: {d.batteryLevel}% • FW: {d.firmwareVersion}
                </Text>
              </View>
            ))}
          </View>
        )}

        {/* 10. FALL ALERTS */}
        {activeScreen === '10_FallAlerts' && (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>10. Fall Alerts &amp; AI Kinematic Explanations</Text>
            {activeDeepLinkUri && (
              <Text style={styles.deepLinkTag}>Opened via Deep Link: {activeDeepLinkUri}</Text>
            )}
            {fallEvents.map((fe) => (
              <View key={fe.id} style={styles.itemRow}>
                <Text style={styles.itemTitle}>
                  {fe.id}: {fe.residentName} in {fe.room} ({fe.confidence}% Confidence)
                </Text>
                <Text style={styles.bodyText}>
                  Status: {fe.status} • Severity: {fe.severity} • {fe.timestamp}
                </Text>
                <Text style={styles.bodyText}>{fe.aiExplanation}</Text>
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel={`Acknowledge fall alert ${fe.id}`}
                  style={styles.primaryBtn}
                  onPress={() => acknowledgeFallAlert(fe.id)}
                >
                  <Text style={styles.primaryBtnText}>Acknowledge Fall Event {fe.id}</Text>
                </TouchableOpacity>
              </View>
            ))}
          </View>
        )}

        {/* 11. EMERGENCY RESPONSE */}
        {activeScreen === '11_EmergencyResponse' && (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>
              11. Emergency Response &amp; Caregiver Communication
            </Text>
            {emergencyAlerts.map((al) => (
              <View key={al.id} style={styles.itemRow}>
                <Text style={styles.itemTitle}>
                  {al.id} — {al.title} (Stage {al.escalationStage}/3)
                </Text>
                <Text style={styles.bodyText}>
                  Resident: {al.residentName} • Status: {al.status} • Detected: {al.detectedAt}
                </Text>
                <View style={styles.rowBtns}>
                  <TouchableOpacity
                    accessibilityRole="button"
                    style={styles.dangerBtn}
                    onPress={() => confirmEmergencyOnMobile(al.id)}
                  >
                    <Text style={styles.primaryBtnText}>Confirm Emergency</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    accessibilityRole="button"
                    style={styles.secondaryBtn}
                    onPress={() => escalateEmergencyOnMobile(al.id)}
                  >
                    <Text style={styles.secondaryBtnText}>
                      Escalate Stage ({regionCode === 'IN' ? '108' : '112'})
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            ))}

            {/* Caregiver Shift Communication Feed */}
            <Text style={[styles.sectionTitle, { marginTop: 14 }]}>
              Caregiver Shift Handover &amp; Team Chat
            </Text>
            {caregiverShiftNotes.map((n) => (
              <View key={n.id} style={styles.itemRow}>
                <Text style={styles.itemTitle}>
                  {n.author} ({n.role}) • {n.timestamp}
                </Text>
                <Text style={styles.bodyText}>{n.message}</Text>
              </View>
            ))}
            <TextInput
              style={styles.input}
              value={shiftNoteInput}
              onChangeText={setShiftNoteInput}
              placeholder="Write caregiver update or responder note..."
            />
            <TouchableOpacity
              accessibilityRole="button"
              style={styles.primaryBtn}
              onPress={() => {
                if (shiftNoteInput.trim()) {
                  postCaregiverShiftNote(shiftNoteInput.trim());
                  setShiftNoteInput('');
                }
              }}
            >
              <Text style={styles.primaryBtnText}>Send Caregiver Shift Update</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* 12. ACTIVITY HISTORY (Offline-Friendly) */}
        {activeScreen === '12_ActivityHistory' && (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>12. Offline-Friendly Activity History</Text>
            <Text style={styles.deepLinkTag}>{lastCachedTimestamp}</Text>
            {activityHistory.map((act) => (
              <View key={act.id} style={styles.itemRow}>
                <Text style={styles.itemTitle}>
                  {act.time} — {act.residentName}: {act.activity} in {act.room}
                </Text>
                <Text style={styles.bodyText}>
                  Duration: {act.duration} • Offline Cache: {act.cachedOffline ? 'Available Offline' : 'Live'}
                </Text>
              </View>
            ))}
          </View>
        )}

        {/* 13. ANALYTICS */}
        {activeScreen === '13_Analytics' && (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>13. Mobility &amp; Fall Analytics</Text>
            <Text style={styles.bodyText}>
              • Monitored Residents: {residents.length}
            </Text>
            <Text style={styles.bodyText}>
              • Recorded Fall Events: {fallEvents.length}
            </Text>
            <Text style={styles.bodyText}>
              • Paired Radar Sensors: {devices.length}
            </Text>
          </View>
        )}

        {/* 14. CAREGIVER MANAGEMENT */}
        {activeScreen === '14_CaregiverManagement' && (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>14. Caregiver Circle &amp; On-Duty Roster</Text>
            {caregivers.map((cg) => (
              <View key={cg.id} style={styles.itemRow}>
                <Text style={styles.itemTitle}>
                  {cg.name} — {cg.role} ({cg.status})
                </Text>
                <Text style={styles.bodyText}>Contact: {cg.phone}</Text>
              </View>
            ))}
          </View>
        )}

        {/* 15. NOTIFICATIONS */}
        {activeScreen === '15_Notifications' && (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>15. Push Notifications &amp; Deep Links</Text>
            <Text style={styles.bodyText}>Expo Push Token: { useMobileEpoStore.getState().expoPushToken }</Text>
            {notifications.map((n) => (
              <TouchableOpacity
                key={n.id}
                accessibilityRole="button"
                style={styles.itemRow}
                onPress={() => handleDeepLink(n.deepLinkUri)}
              >
                <Text style={styles.itemTitle}>
                  {n.title} ({n.time})
                </Text>
                <Text style={styles.bodyText}>{n.body}</Text>
                <Text style={styles.deepLinkTag}>Tap to open: {n.deepLinkUri}</Text>
              </TouchableOpacity>
            ))}
          </View>
        )}

        {/* 16. SUBSCRIPTION (Razorpay India & Stripe EU Sandbox) */}
        {activeScreen === '16_Subscription' && (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>
              16. Subscription &amp; Sandbox Billing (Razorpay India / Stripe EU)
            </Text>
            <Text style={styles.bodyText}>Active Plan: {activePlanId.toUpperCase()}</Text>
            <View style={styles.rowBtns}>
              <TouchableOpacity
                accessibilityRole="button"
                style={styles.primaryBtn}
                onPress={() => startSandboxPaymentCheckout('pro', 'IN')}
              >
                <Text style={styles.primaryBtnText}>Razorpay Sandbox (₹699 INR)</Text>
              </TouchableOpacity>
              <TouchableOpacity
                accessibilityRole="button"
                style={styles.secondaryBtn}
                onPress={() => startSandboxPaymentCheckout('pro', 'EU')}
              >
                <Text style={styles.secondaryBtnText}>Stripe Sandbox (€19 EUR)</Text>
              </TouchableOpacity>
            </View>
            {lastCheckoutSession && (
              <View style={styles.itemRow}>
                <Text style={styles.itemTitle}>
                  Sandbox Checkout Session Created ({lastCheckoutSession.provider.toUpperCase()})
                </Text>
                <Text style={styles.bodyText}>
                  Session ID: {lastCheckoutSession.checkout_session_id} • Order/Intent:{' '}
                  {lastCheckoutSession.gateway_order_or_intent_id} • Amount:{' '}
                  {lastCheckoutSession.currency} {lastCheckoutSession.amount_major}
                </Text>
              </View>
            )}
          </View>
        )}

        {/* 17. SETTINGS (Accessibility, Biometrics, Offline Sync) */}
        {activeScreen === '17_Settings' && (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>17. Accessibility, Security &amp; Privacy Settings</Text>
            <TouchableOpacity
              accessibilityRole="switch"
              accessibilityState={{ checked: accessibilityLargeText }}
              style={styles.itemRow}
              onPress={() => toggleAccessibilitySetting('accessibilityLargeText')}
            >
              <Text style={styles.itemTitle}>
                Large Accessibility Typography: {accessibilityLargeText ? 'ENABLED' : 'OFF'}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              accessibilityRole="switch"
              accessibilityState={{ checked: accessibilityHighContrast }}
              style={styles.itemRow}
              onPress={() => toggleAccessibilitySetting('accessibilityHighContrast')}
            >
              <Text style={styles.itemTitle}>
                High-Contrast Caregiver Theme: {accessibilityHighContrast ? 'ENABLED' : 'OFF'}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              accessibilityRole="switch"
              accessibilityState={{ checked: biometricUnlockEnabled }}
              style={styles.itemRow}
              onPress={() => toggleAccessibilitySetting('biometricUnlockEnabled')}
            >
              <Text style={styles.itemTitle}>
                FaceID / Biometric Emergency Unlock: {biometricUnlockEnabled ? 'ENABLED' : 'OFF'}
              </Text>
            </TouchableOpacity>
          </View>
        )}

        {/* 18. SUPPORT */}
        {activeScreen === '18_Support' && (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>18. 24/7 Caregiver &amp; Hardware Support</Text>
            <Text style={styles.bodyText}>
              • India Toll-Free Care Desk: 1800-425-EPO1 (108 Emergency Integration)
            </Text>
            <Text style={styles.bodyText}>
              • EU Support Desk (Munich): +49 89 1234 5600 (112 Emergency Integration)
            </Text>
            <Text style={styles.bodyText}>
              • Hardware Target: TI IWRL6432 60GHz mmWave + ESP32-S3 Edge Gateway
            </Text>
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  topHeader: {
    backgroundColor: '#06281E',
    paddingTop: 18,
    paddingBottom: 12,
    paddingHorizontal: 16,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  brandTitle: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
  brandSub: {
    color: '#A7F3D0',
    fontSize: 12,
    marginTop: 2,
  },
  statusPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  statusOnline: {
    backgroundColor: '#0E7C55',
  },
  statusOffline: {
    backgroundColor: '#D97706',
  },
  statusPillText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
  residentSwitcherRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 10,
  },
  switcherLabel: {
    color: '#D1FAE5',
    fontSize: 12,
    fontWeight: '600',
  },
  residentChip: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: '#0B3B2D',
  },
  residentChipActive: {
    backgroundColor: '#10B981',
  },
  residentChipText: {
    color: '#E2E8F0',
    fontSize: 11,
    fontWeight: '600',
  },
  residentChipTextActive: {
    color: '#042F2E',
    fontWeight: '800',
  },
  pushBanner: {
    backgroundColor: '#E5484D',
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  pushBannerTitle: {
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: 13,
  },
  pushBannerBody: {
    color: '#FFE4E6',
    fontSize: 11,
    marginTop: 2,
  },
  screenSelectorStrip: {
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    paddingVertical: 8,
    paddingHorizontal: 8,
  },
  screenTab: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    marginRight: 6,
    backgroundColor: '#F1F5F9',
  },
  screenTabActive: {
    backgroundColor: '#0E7C55',
  },
  screenTabText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#334155',
  },
  screenTabTextActive: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
  contentScroll: {
    flex: 1,
  },
  contentInner: {
    padding: 16,
  },
  cardHero: {
    backgroundColor: '#06281E',
    borderRadius: 16,
    padding: 20,
  },
  heroBadge: {
    color: '#34D399',
    fontSize: 11,
    fontWeight: '800',
    marginBottom: 6,
  },
  heroTitle: {
    color: '#FFFFFF',
    fontWeight: '800',
    marginBottom: 8,
  },
  heroSubtitle: {
    color: '#CBD5E1',
    fontSize: 13,
    lineHeight: 19,
    marginBottom: 16,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
    marginBottom: 10,
  },
  bodyText: {
    fontSize: 13,
    color: '#475569',
    marginBottom: 6,
    lineHeight: 19,
  },
  deepLinkTag: {
    fontSize: 11,
    fontWeight: '700',
    color: '#0E7C55',
    marginBottom: 8,
  },
  input: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    marginBottom: 10,
    backgroundColor: '#F8FAFC',
  },
  rowBtns: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 8,
  },
  primaryBtn: {
    backgroundColor: '#0E7C55',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
    marginTop: 6,
  },
  dangerBtn: {
    backgroundColor: '#E5484D',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
    marginTop: 6,
  },
  secondaryBtn: {
    backgroundColor: '#E2E8F0',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
    marginTop: 6,
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 13,
  },
  secondaryBtnText: {
    color: '#1E293B',
    fontWeight: '700',
    fontSize: 13,
  },
  itemRow: {
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  itemTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
    marginBottom: 2,
  },
});
