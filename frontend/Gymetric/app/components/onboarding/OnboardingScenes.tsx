import React, { useEffect } from "react"
import { StyleSheet, Text, TextInput, View } from "react-native"
import Animated, {
  cancelAnimation,
  Easing,
  SharedValue,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from "react-native-reanimated"
import { Check, CheckCheck, DoorOpen, Fingerprint, LockKeyhole, LockKeyholeOpen } from "lucide-react-native"

// Each scene is a small piece of GymKarta that plays one change when its slide is in view:
// a due payment turns paid, a WhatsApp reminder gets read and answered, a fingerprint opens
// the door, the month's takings count up. Off screen a scene rests on its first frame; with
// Reduce Motion it shows its last frame and never moves.

export type SceneKind = "clients" | "whatsapp" | "entrance" | "earnings"

const INK = "#0F172A"
const MUTED = "#64748B"
const LINE = "#E2E8F0"
const INDIGO = "#4F46E5"
const INDIGO_SOFT = "#EEF2FF"
const INDIGO_MID = "#C7D2FE"
const GREEN = "#059669"
const GREEN_SOFT = "#ECFDF5"
const AMBER = "#B45309"
const AMBER_SOFT = "#FFFBEB"
const ROSE = "#BE123C"
const ROSE_SOFT = "#FFF1F2"
const WA_HEADER = "#008069"
const WA_CHAT = "#EFEAE2"
const WA_OUT = "#D9FDD3"
const WA_READ = "#53BDEB"

// Where each scene's clock stops; Reduce Motion jumps straight here.
const END: Record<SceneKind, number> = { clients: 1800, whatsapp: 3400, entrance: 3000, earnings: 1700 }
const START_DELAY = 250

// 0→1 progress of a step that starts at `start` ms and lasts `dur` ms, eased out.
function step(t: number, start: number, dur: number) {
  "worklet"
  const p = Math.min(1, Math.max(0, (t - start) / dur))
  return 1 - Math.pow(1 - p, 3)
}

function useSceneClock(kind: SceneKind, active: boolean, reduced: boolean) {
  const t = useSharedValue(reduced ? END[kind] : 0)
  useEffect(() => {
    cancelAnimation(t)
    if (reduced) {
      t.value = END[kind]
      return
    }
    if (!active) {
      t.value = 0
      return
    }
    t.value = 0
    t.value = withDelay(START_DELAY, withTiming(END[kind], { duration: END[kind], easing: Easing.linear }))
    return () => cancelAnimation(t)
  }, [active, reduced, kind, t])
  return t
}

const useFadeIn = (t: SharedValue<number>, start: number, dur: number, rise = 0, fromScale = 1) =>
  useAnimatedStyle(() => {
    const p = step(t.value, start, dur)
    return {
      opacity: p,
      transform: [{ translateY: (1 - p) * rise }, { scale: fromScale + (1 - fromScale) * p }],
    }
  })

const useFadeOut = (t: SharedValue<number>, start: number, dur: number) =>
  useAnimatedStyle(() => ({ opacity: 1 - step(t.value, start, dur) }))

const Label = ({ style, lines = 1, children }: { style?: any; lines?: number; children: React.ReactNode }) => (
  <Text allowFontScaling={false} numberOfLines={lines} style={style}>
    {children}
  </Text>
)

const Avatar = ({ initials, tint, ink }: { initials: string; tint: string; ink: string }) => (
  <View style={[styles.avatar, { backgroundColor: tint }]}>
    <Label style={[styles.avatarText, { color: ink }]}>{initials}</Label>
  </View>
)

const Chip = ({ label, ink, tint, icon }: { label: string; ink: string; tint: string; icon?: React.ReactNode }) => (
  <View style={[styles.chip, { backgroundColor: tint }]}>
    {icon}
    <Label style={[styles.chipText, { color: ink }]}>{label}</Label>
  </View>
)

/* ---------- Clients: a due payment turns paid ---------- */

const ClientRow = ({
  initials,
  name,
  plan,
  children,
  last,
}: {
  initials: string
  name: string
  plan: string
  children: React.ReactNode
  last?: boolean
}) => (
  <View style={[styles.row, !last && styles.rowLine]}>
    <Avatar initials={initials} tint={INDIGO_SOFT} ink={INDIGO} />
    <View style={styles.rowText}>
      <Label style={styles.rowName}>{name}</Label>
      <Label style={styles.rowMeta}>{plan}</Label>
    </View>
    {children}
  </View>
)

const ClientsScene = ({ t }: { t: SharedValue<number> }) => {
  const due = useFadeOut(t, 500, 220)
  const paid = useFadeIn(t, 560, 380, 0, 0.8)
  const toast = useFadeIn(t, 1000, 450, 10)
  return (
    <View style={styles.fill}>
      <View style={styles.card}>
        <View style={styles.cardHead}>
          <Label style={styles.cardTitle}>Clients</Label>
          <Label style={styles.cardMeta}>248 active</Label>
        </View>
        <ClientRow initials="RS" name="Rahul Sharma" plan="Monthly">
          <Chip label="Active" ink={GREEN} tint={GREEN_SOFT} />
        </ClientRow>
        <ClientRow initials="PN" name="Priya Nair" plan="3 months">
          <Chip label="Ends today" ink={AMBER} tint={AMBER_SOFT} />
        </ClientRow>
        <ClientRow initials="AV" name="Amit Verma" plan="Monthly" last>
          <View>
            <Animated.View style={due}>
              <Chip label="Due ₹1,500" ink={ROSE} tint={ROSE_SOFT} />
            </Animated.View>
            <Animated.View style={[StyleSheet.absoluteFill, styles.chipSwap, paid]}>
              <Chip label="Paid" ink={GREEN} tint={GREEN_SOFT} icon={<Check size={12} color={GREEN} strokeWidth={3} />} />
            </Animated.View>
          </View>
        </ClientRow>
      </View>
      <Animated.View style={[styles.toast, toast]}>
        <View style={[styles.toastDot, { backgroundColor: GREEN }]}>
          <Check size={12} color="#FFFFFF" strokeWidth={3} />
        </View>
        <Label style={styles.toastText}>₹1,500 collected from Amit · UPI</Label>
      </Animated.View>
    </View>
  )
}

/* ---------- WhatsApp: reminder delivered, read, answered ---------- */

const WhatsAppScene = ({ t }: { t: SharedValue<number> }) => {
  const outgoing = useFadeIn(t, 0, 380, 14, 0.94)
  const sent = useFadeOut(t, 900, 150)
  const delivered = useAnimatedStyle(() => ({
    opacity: step(t.value, 900, 150) * (1 - step(t.value, 1700, 200)),
  }))
  const read = useFadeIn(t, 1700, 250, 0, 0.7)
  const reply = useFadeIn(t, 2500, 400, 14, 0.94)
  return (
    <View style={styles.fill}>
      <View style={[styles.card, styles.chatCard]}>
        <View style={styles.waHeader}>
          <Avatar initials="IG" tint="#FFFFFF" ink={WA_HEADER} />
          <View style={styles.rowText}>
            <Label style={styles.waName}>Iron Gym</Label>
            <Label style={styles.waSub}>to Priya Nair</Label>
          </View>
        </View>
        <View style={styles.waChat}>
          <View style={styles.waDay}>
            <Label style={styles.waDayText}>Today</Label>
          </View>
          <Animated.View style={[styles.bubble, styles.bubbleOut, outgoing]}>
            <Label lines={3} style={styles.bubbleText}>
              {"Hi Priya, your 3 month plan ends today. Renew at the desk to keep training."}
            </Label>
            <View style={styles.bubbleMeta}>
              <Label style={styles.bubbleTime}>9:00 am</Label>
              <View style={styles.ticks}>
                <Animated.View style={[styles.tick, sent]}>
                  <Check size={14} color={MUTED} strokeWidth={2.4} />
                </Animated.View>
                <Animated.View style={[styles.tick, delivered]}>
                  <CheckCheck size={14} color={MUTED} strokeWidth={2.4} />
                </Animated.View>
                <Animated.View style={[styles.tick, read]}>
                  <CheckCheck size={14} color={WA_READ} strokeWidth={2.4} />
                </Animated.View>
              </View>
            </View>
          </Animated.View>
          <Animated.View style={[styles.bubble, styles.bubbleIn, reply]}>
            <Label lines={2} style={styles.bubbleText}>{"Renewing this evening, thanks!"}</Label>
            <View style={styles.bubbleMeta}>
              <Label style={styles.bubbleTime}>9:14 am</Label>
            </View>
          </Animated.View>
        </View>
      </View>
    </View>
  )
}

/* ---------- Entrance: fingerprint, door opens, check-in logged ---------- */

const PAD = 78

const EntranceScene = ({ t }: { t: SharedValue<number> }) => {
  const scan = useAnimatedStyle(() => {
    // One pass down and back up over the finger, then gone.
    const down = step(t.value, 0, 520)
    const up = step(t.value, 520, 420)
    return {
      opacity: 1 - step(t.value, 940, 160),
      transform: [{ translateY: (down - up) * (PAD - 3) }],
    }
  })
  const matched = useFadeIn(t, 1000, 260)
  const padRing = useAnimatedStyle(() => {
    const p = step(t.value, 1000, 260)
    return { borderColor: p > 0.5 ? GREEN : "#334155" }
  })
  const clock = useFadeOut(t, 1050, 180)
  const welcome = useFadeIn(t, 1150, 260)
  const locked = useFadeOut(t, 1450, 160)
  const open = useFadeIn(t, 1500, 320, 0, 0.7)
  const doorPill = useAnimatedStyle(() => {
    const p = step(t.value, 1450, 300)
    return { backgroundColor: p > 0.5 ? GREEN_SOFT : "#F1F5F9" }
  })
  const doorClosed = useFadeOut(t, 1450, 160)
  const doorOpened = useFadeIn(t, 1500, 300)
  const entry = useFadeIn(t, 2100, 480, 16)

  return (
    <View style={[styles.fill, styles.entrance]}>
      <View style={styles.readerRow}>
        <View style={styles.reader}>
          <View style={styles.readerScreen}>
            <Animated.View style={clock}>
              <Label style={styles.readerClock}>06:02</Label>
            </Animated.View>
            <Animated.View style={[StyleSheet.absoluteFill, styles.center, welcome]}>
              <Label style={styles.readerWelcome}>Welcome, Rahul</Label>
            </Animated.View>
          </View>
          <Animated.View style={[styles.pad, padRing]}>
            <Fingerprint size={46} color="#818CF8" strokeWidth={1.5} />
            <Animated.View style={[StyleSheet.absoluteFill, styles.center, matched]}>
              <Fingerprint size={46} color="#34D399" strokeWidth={1.5} />
            </Animated.View>
            <Animated.View style={[styles.scanLine, scan]} />
          </Animated.View>
        </View>
        <Animated.View style={[styles.door, doorPill]}>
          <View style={styles.doorIcon}>
            <Animated.View style={locked}>
              <LockKeyhole size={22} color={MUTED} />
            </Animated.View>
            <Animated.View style={[StyleSheet.absoluteFill, styles.center, open]}>
              <LockKeyholeOpen size={22} color={GREEN} />
            </Animated.View>
          </View>
          <View>
            <Animated.View style={doorClosed}>
              <Label style={styles.doorText}>Door locked</Label>
            </Animated.View>
            <Animated.View style={[StyleSheet.absoluteFill, doorOpened]}>
              <Label style={[styles.doorText, { color: GREEN }]}>Door opened</Label>
            </Animated.View>
          </View>
        </Animated.View>
      </View>
      <Animated.View style={[styles.card, styles.entryCard, entry]}>
        <Avatar initials="RS" tint={INDIGO_SOFT} ink={INDIGO} />
        <View style={styles.rowText}>
          <Label style={styles.rowName}>Rahul Sharma</Label>
          <Label style={styles.rowMeta}>Checked in · 6:02 am</Label>
        </View>
        <DoorOpen size={18} color={GREEN} />
      </Animated.View>
    </View>
  )
}

/* ---------- Earnings: the month's takings count up ---------- */

const AnimatedTextInput = Animated.createAnimatedComponent(TextInput)
const MONTH_TOTAL = 184500
const BARS = [0.42, 0.58, 0.36, 0.7, 0.52, 0.88, 0.64]
const DAYS = ["M", "T", "W", "T", "F", "S", "S"]

function rupees(value: number) {
  "worklet"
  const digits = Math.round(value).toString()
  if (digits.length <= 3) return "₹" + digits
  let rest = digits.slice(0, -3)
  const groups: string[] = []
  while (rest.length > 2) {
    groups.unshift(rest.slice(-2))
    rest = rest.slice(0, -2)
  }
  if (rest) groups.unshift(rest)
  return "₹" + groups.join(",") + "," + digits.slice(-3)
}

const Bar = ({ t, index, height, today }: { t: SharedValue<number>; index: number; height: number; today: boolean }) => {
  const style = useAnimatedStyle(() => ({
    transform: [{ scaleY: Math.max(0.02, step(t.value, 150 + index * 70, 520)) }],
  }))
  return (
    <View style={styles.barSlot}>
      <View style={styles.barTrack}>
        <Animated.View
          style={[styles.bar, { height: `${height * 100}%`, backgroundColor: today ? INDIGO : INDIGO_MID }, style]}
        />
      </View>
      <Label style={[styles.barDay, today && { color: INDIGO, fontWeight: "700" }]}>{DAYS[index]}</Label>
    </View>
  )
}

const EarningsScene = ({ t }: { t: SharedValue<number> }) => {
  const total = useAnimatedProps(() => {
    const p = step(t.value, 0, 1300)
    return { text: rupees(MONTH_TOTAL * p), defaultValue: rupees(MONTH_TOTAL * p) } as any
  })
  const growth = useFadeIn(t, 1250, 400, 6)
  return (
    <View style={styles.fill}>
      <View style={[styles.card, styles.earnCard]}>
        <Label style={styles.cardMeta}>Collected this month</Label>
        <AnimatedTextInput
          editable={false}
          pointerEvents="none"
          allowFontScaling={false}
          defaultValue={rupees(0)}
          animatedProps={total}
          style={styles.total}
        />
        <Animated.View style={[styles.growth, growth]}>
          <Label style={styles.growthText}>₹12,000 today · 9 renewals this week</Label>
        </Animated.View>
        <View style={styles.bars}>
          {BARS.map((height, index) => (
            <Bar key={index} t={t} index={index} height={height} today={index === BARS.length - 2} />
          ))}
        </View>
      </View>
    </View>
  )
}

export const OnboardingScene = ({
  kind,
  active,
  reduced,
}: {
  kind: SceneKind
  active: boolean
  reduced: boolean
}) => {
  const t = useSceneClock(kind, active, reduced)
  return (
    <View style={styles.stage} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {kind === "clients" && <ClientsScene t={t} />}
      {kind === "whatsapp" && <WhatsAppScene t={t} />}
      {kind === "entrance" && <EntranceScene t={t} />}
      {kind === "earnings" && <EarningsScene t={t} />}
    </View>
  )
}

const shadow = {
  shadowColor: INK,
  shadowOpacity: 0.08,
  shadowRadius: 16,
  shadowOffset: { width: 0, height: 6 },
  elevation: 3,
}

const styles = StyleSheet.create({
  stage: {
    flex: 1,
    borderRadius: 28,
    backgroundColor: INDIGO_SOFT,
    padding: 18,
    justifyContent: "center",
    overflow: "hidden",
  },
  fill: { flex: 1, justifyContent: "center" },
  center: { alignItems: "center", justifyContent: "center" },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: LINE,
    ...shadow,
  },
  cardHead: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 4,
  },
  cardTitle: { fontSize: 15, fontWeight: "700", color: INK },
  cardMeta: { fontSize: 12, color: MUTED },
  row: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 14, paddingVertical: 10 },
  rowLine: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: LINE },
  rowText: { flex: 1, minWidth: 0 },
  rowName: { fontSize: 13, fontWeight: "600", color: INK },
  rowMeta: { fontSize: 11.5, color: MUTED, marginTop: 1 },
  avatar: { width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center" },
  avatarText: { fontSize: 11, fontWeight: "700" },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  chipText: { fontSize: 11, fontWeight: "600" },
  chipSwap: { alignItems: "flex-end", justifyContent: "center" },
  toast: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "center",
    gap: 8,
    marginTop: 14,
    backgroundColor: "#FFFFFF",
    borderRadius: 999,
    paddingLeft: 6,
    paddingRight: 12,
    paddingVertical: 6,
    ...shadow,
  },
  toastDot: { width: 20, height: 20, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  toastText: { fontSize: 12, fontWeight: "600", color: INK },

  chatCard: { overflow: "hidden" },
  waHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: WA_HEADER,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  waName: { fontSize: 13, fontWeight: "700", color: "#FFFFFF" },
  waSub: { fontSize: 11, color: "#D1FAE5" },
  waChat: { backgroundColor: WA_CHAT, paddingHorizontal: 10, paddingTop: 8, paddingBottom: 12, gap: 8 },
  waDay: {
    alignSelf: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  waDayText: { fontSize: 10.5, color: MUTED },
  bubble: { maxWidth: "82%", borderRadius: 10, paddingHorizontal: 9, paddingTop: 6, paddingBottom: 4 },
  bubbleOut: { alignSelf: "flex-end", backgroundColor: WA_OUT, borderTopRightRadius: 3 },
  bubbleIn: { alignSelf: "flex-start", backgroundColor: "#FFFFFF", borderTopLeftRadius: 3 },
  bubbleText: { fontSize: 12.5, lineHeight: 17, color: INK },
  bubbleMeta: { flexDirection: "row", alignItems: "center", justifyContent: "flex-end", gap: 3, marginTop: 2 },
  bubbleTime: { fontSize: 10, color: MUTED },
  ticks: { width: 14, height: 14 },
  tick: { position: "absolute", left: 0, top: 0 },

  entrance: { gap: 14 },
  readerRow: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 14 },
  reader: {
    width: 118,
    alignItems: "center",
    backgroundColor: "#1E293B",
    borderRadius: 18,
    paddingTop: 10,
    paddingBottom: 14,
    gap: 10,
    ...shadow,
  },
  readerScreen: {
    width: 94,
    height: 26,
    borderRadius: 6,
    backgroundColor: "#0F172A",
    alignItems: "center",
    justifyContent: "center",
  },
  readerClock: { fontSize: 12, fontWeight: "700", color: "#E2E8F0", letterSpacing: 1 },
  readerWelcome: { fontSize: 10, fontWeight: "700", color: "#34D399" },
  pad: {
    width: PAD,
    height: PAD,
    borderRadius: 14,
    borderWidth: 2,
    backgroundColor: "#0F172A",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  scanLine: {
    position: "absolute",
    top: 0,
    left: 6,
    right: 6,
    height: 3,
    borderRadius: 2,
    backgroundColor: "#818CF8",
    shadowColor: "#818CF8",
    shadowOpacity: 0.9,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 0 },
  },
  door: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  doorIcon: { width: 22, height: 22 },
  doorText: { fontSize: 12.5, fontWeight: "700", color: MUTED, width: 84 },
  entryCard: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 14, paddingVertical: 10 },

  earnCard: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 12 },
  total: { fontSize: 30, fontWeight: "800", color: INK, padding: 0, marginTop: 2, letterSpacing: -0.5 },
  growth: { marginTop: 2 },
  growthText: { fontSize: 12, fontWeight: "600", color: GREEN },
  bars: { flexDirection: "row", alignItems: "flex-end", gap: 8, height: 96, marginTop: 14 },
  barSlot: { flex: 1, alignItems: "center", gap: 6, height: "100%" },
  barTrack: { flex: 1, width: "100%", justifyContent: "flex-end" },
  bar: { width: "100%", borderRadius: 6, transformOrigin: "bottom" },
  barDay: { fontSize: 10.5, color: MUTED },
})
