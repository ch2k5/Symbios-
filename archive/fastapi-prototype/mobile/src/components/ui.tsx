import { BottomTabBarHeightContext } from '@react-navigation/bottom-tabs'
import { ArrowLeft } from 'lucide-react-native'
import {
  Children,
  forwardRef,
  useContext,
  type ComponentRef,
  type ComponentType,
  type ReactNode,
} from 'react'
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { HIT, colors, elevation, radius, space, type } from '../theme'

/**
 * Wrap plain words in a <Text>, and leave real elements alone.
 *
 * React Native refuses to render a bare string inside a <View>, and a caller
 * writing `Code: {value}` hands over an array of strings rather than one —
 * which a `typeof children === 'string'` test misses, and the app then logs
 * an error for every render.
 */
function words(children: ReactNode, style: StyleProp<TextStyle>): ReactNode {
  const parts = Children.toArray(children)
  const plain =
    parts.length > 0 &&
    parts.every((c) => typeof c === 'string' || typeof c === 'number')
  return plain ? <Text style={style}>{children}</Text> : children
}

/* ------------------------------------------------------------------ *
 * The shell
 * ------------------------------------------------------------------ */

/**
 * Page frame.
 *
 * A yellow band carries the title and runs on a little way behind the first
 * plate, so the screen reads as one sheet of paint with white cards laid over
 * it rather than a header stuck on top of a list.
 *
 * `action` is the one thing this screen is for. It sits in a sheet pinned to
 * the bottom, inside the thumb's reach, and never scrolls away — on a phone
 * held one-handed the main action must not be something you have to go
 * looking for.
 */
export function Screen({
  title,
  onBack,
  right,
  action,
  children,
  scroll = true,
  tone = 'page',
  style,
}: {
  title?: string
  onBack?: () => void
  right?: ReactNode
  action?: ReactNode
  children: ReactNode
  scroll?: boolean
  /** `brand` is a full sheet of yellow, kept for the way in to the app. */
  tone?: 'page' | 'brand' | 'ink'
  style?: StyleProp<ViewStyle>
}) {
  const insets = useSafeAreaInsets()
  // Inside the tab navigator the dock already covers the bottom inset; a
  // screen pushed over the tabs has to keep clear of it itself.
  const inTabs = useContext(BottomTabBarHeightContext) !== undefined
  const plain = tone !== 'page'
  const pageColour = {
    page: colors.page,
    brand: colors.paint,
    ink: colors.foreground,
  }[tone]

  const body = (
    <View
      style={[
        styles.body,
        plain && styles.bodyPlain,
        // Room for the action sheet, so the last plate is never trapped under it.
        action ? { paddingBottom: space.xxl + space.md } : null,
        !inTabs && !action ? { paddingBottom: space.md + insets.bottom } : null,
        style,
      ]}
    >
      {!plain && <View style={styles.paintRun} pointerEvents="none" />}
      {children}
    </View>
  )

  return (
    <View style={[styles.screen, { backgroundColor: pageColour }]}>
      <View style={{ height: insets.top, backgroundColor: plain ? pageColour : colors.paint }} />

      {title !== undefined && (
        <View style={[styles.header, plain && { backgroundColor: pageColour }]}>
          {onBack && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Go back"
              onPress={onBack}
              hitSlop={8}
              style={({ pressed }) => [styles.headerButton, pressed && styles.headerButtonDown]}
            >
              <ArrowLeft size={22} color={tone === 'ink' ? colors.onInk : colors.ink} />
            </Pressable>
          )}
          <Text
            numberOfLines={1}
            style={[
              type.title,
              styles.headerTitle,
              { color: tone === 'ink' ? colors.onInk : colors.ink },
            ]}
          >
            {title}
          </Text>
          {right}
        </View>
      )}

      {scroll ? (
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}
        >
          {body}
        </ScrollView>
      ) : (
        body
      )}

      {action && (
        <View
          style={[
            styles.actionSheet,
            { paddingBottom: space.sm + (inTabs ? 0 : insets.bottom) },
          ]}
        >
          {action}
        </View>
      )}
    </View>
  )
}

/** A white card. Everything on a page lives on one of these. */
export function Plate({
  children,
  style,
  gap = space.md,
}: {
  children: ReactNode
  style?: StyleProp<ViewStyle>
  gap?: number
}) {
  return <View style={[styles.plate, { gap }, style]}>{children}</View>
}

export function Section({
  heading,
  children,
  right,
}: {
  heading: string
  children: ReactNode
  right?: ReactNode
}) {
  return (
    <View style={styles.section}>
      <View style={styles.sectionHead}>
        <Text style={[type.section, styles.sectionHeading]}>{heading}</Text>
        {right}
      </View>
      {children}
    </View>
  )
}

/* ------------------------------------------------------------------ *
 * Text
 * ------------------------------------------------------------------ */

export function Title({
  children,
  dark = false,
  style,
}: {
  children: ReactNode
  dark?: boolean
  style?: StyleProp<TextStyle>
}) {
  return (
    <Text style={[type.title, { color: dark ? colors.onInk : colors.ink }, style]}>
      {children}
    </Text>
  )
}

export function Body({
  children,
  dark = false,
  style,
}: {
  children: ReactNode
  dark?: boolean
  style?: StyleProp<TextStyle>
}) {
  return (
    <Text style={[type.body, { color: dark ? colors.onInkMuted : colors.inkMuted }, style]}>
      {children}
    </Text>
  )
}

/**
 * The hero number. Litres and kilometres are what both sides of this app are
 * actually about, so they are set large, tight and in lining figures that line
 * up down a column.
 */
export function Figure({
  value,
  unit,
  size = 'hero',
}: {
  value: string
  unit?: string
  size?: 'hero' | 'figure'
}) {
  return (
    <View style={styles.figure}>
      <Text style={[type[size], styles.figureValue]}>{value}</Text>
      {unit && <Text style={[type.section, styles.figureUnit]}>{unit}</Text>}
    </View>
  )
}

/** Label above, value below. Two to a row. */
export function Facts({ items }: { items: { label: string; value: ReactNode }[] }) {
  return (
    <View style={styles.facts}>
      {items.map((f) => (
        <View key={f.label} style={styles.fact}>
          <Text style={[type.small, styles.factLabel]}>{f.label}</Text>
          {words(f.value, [type.bodyStrong, styles.factValue])}
        </View>
      ))}
    </View>
  )
}

/* ------------------------------------------------------------------ *
 * Actions
 * ------------------------------------------------------------------ */

type Tone = 'primary' | 'secondary' | 'quiet' | 'danger' | 'inverse'

/**
 * One primary button per screen, in yellow. Secondary buttons are outlined
 * white; quiet ones are text with a tap target around them.
 */
export function Button({
  label,
  onPress,
  busy = false,
  disabled = false,
  tone = 'primary',
  icon: Icon,
  big = false,
}: {
  label: string
  onPress: () => void
  busy?: boolean
  disabled?: boolean
  tone?: Tone
  icon?: ComponentType<{ size?: number; color?: string }>
  big?: boolean
}) {
  const off = disabled || busy
  const palette: Record<Tone, { bg: string; fg: string; border: string }> = {
    primary: { bg: colors.paint, fg: colors.ink, border: colors.paint },
    secondary: { bg: colors.plate, fg: colors.ink, border: colors.control },
    quiet: { bg: 'transparent', fg: colors.ink, border: 'transparent' },
    danger: { bg: colors.plate, fg: colors.urgent, border: colors.urgent },
    inverse: { bg: colors.foreground, fg: colors.onInk, border: colors.foreground },
  }
  const p = palette[tone]

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: off, busy }}
      disabled={off}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        big && styles.buttonBig,
        {
          backgroundColor: off && tone === 'primary' ? colors.raised : p.bg,
          borderColor: off ? 'transparent' : p.border,
          opacity: off && tone !== 'primary' ? 0.5 : 1,
          transform: [{ scale: pressed ? 0.98 : 1 }],
        },
      ]}
    >
      {busy ? (
        <ActivityIndicator color={p.fg} />
      ) : (
        <>
          {Icon && <Icon size={19} color={off ? colors.inkFaint : p.fg} />}
          <Text
            style={[
              big ? type.section : type.bodyStrong,
              styles.buttonLabel,
              { color: off ? colors.inkFaint : p.fg },
            ]}
          >
            {label}
          </Text>
        </>
      )}
    </Pressable>
  )
}

export function LinkButton({
  label,
  onPress,
  disabled = false,
  dark = false,
}: {
  label: string
  onPress: () => void
  disabled?: boolean
  dark?: boolean
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.link, { opacity: disabled ? 0.4 : pressed ? 0.6 : 1 }]}
    >
      <Text style={[type.label, styles.linkText, { color: dark ? colors.onInk : colors.ink }]}>
        {label}
      </Text>
    </Pressable>
  )
}

/** A tappable row inside a list plate. */
export function Row({
  title,
  subtitle,
  meta,
  onPress,
  leading,
  trailing,
  first = false,
}: {
  title: string
  subtitle?: ReactNode
  meta?: ReactNode
  onPress?: () => void
  leading?: ReactNode
  trailing?: ReactNode
  first?: boolean
}) {
  const inner = (
    <>
      {leading}
      <View style={styles.rowGrow}>
        <Text style={[type.bodyStrong, styles.rowTitle]} numberOfLines={2}>
          {title}
        </Text>
        {words(subtitle, [type.small, styles.rowSubtitle])}
      </View>
      {words(meta, [type.bodyStrong, styles.rowMeta])}
      {trailing}
    </>
  )

  if (!onPress)
    return <View style={[styles.row, !first && styles.rowDivided]}>{inner}</View>

  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        !first && styles.rowDivided,
        pressed && { backgroundColor: colors.page },
      ]}
    >
      {inner}
    </Pressable>
  )
}

/** A list plate: rows share one card and are told apart by a hairline. */
export function List({ children }: { children: ReactNode }) {
  return <View style={styles.list}>{children}</View>
}

/* ------------------------------------------------------------------ *
 * Filters
 * ------------------------------------------------------------------ */

/**
 * A row of filter chips.
 *
 * On the grey page the chosen chip takes the paint. On the yellow band it
 * cannot — yellow on yellow says nothing — so there it goes to ink instead,
 * and the contrast runs the other way.
 */
export function Chips<T>({
  label,
  options,
  value,
  onChange,
  onPaint = false,
}: {
  label: string
  options: { value: T; label: string }[]
  value: T
  onChange: (value: T) => void
  onPaint?: boolean
}) {
  return (
    <View style={styles.chipsBlock}>
      <Text style={[type.small, onPaint ? styles.chipsLabelOnPaint : styles.chipsLabel]}>
        {label}
      </Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chips}
      >
        {options.map((o) => {
          const on = o.value === value
          return (
            <Pressable
              key={String(o.value)}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
              onPress={() => onChange(o.value)}
              style={({ pressed }) => [
                styles.chip,
                on && (onPaint ? styles.chipOnInk : styles.chipOn),
                pressed && { transform: [{ scale: 0.97 }] },
              ]}
            >
              <Text
                style={[
                  type.label,
                  { color: on && onPaint ? colors.onInk : colors.ink },
                ]}
              >
                {o.label}
              </Text>
            </Pressable>
          )
        })}
      </ScrollView>
    </View>
  )
}

/* ------------------------------------------------------------------ *
 * Forms
 * ------------------------------------------------------------------ */

type FieldProps = TextInputProps & {
  label: string
  error?: string | null
  hint?: string
  /** Set the value large and centred, for a single number or code. */
  big?: boolean
}

/** Labelled text field. The error replaces the hint, never both. */
export const Field = forwardRef<ComponentRef<typeof TextInput>, FieldProps>(
  function Field({ label, error, hint, big, style, ...props }, ref) {
    return (
      <View style={styles.field}>
        <Text style={[type.label, styles.fieldLabel]}>{label}</Text>
        <TextInput
          ref={ref}
          accessibilityLabel={label}
          placeholderTextColor={colors.inkFaint}
          style={[
            styles.input,
            big ? styles.inputBig : type.body,
            error ? styles.inputBad : null,
            style,
          ]}
          {...props}
        />
        {error ? (
          <Text style={[type.small, styles.fieldError]} accessibilityLiveRegion="polite">
            {error}
          </Text>
        ) : hint ? (
          <Text style={[type.small, styles.fieldHint]}>{hint}</Text>
        ) : null}
      </View>
    )
  },
)

/** Stacked chooser with a line of explanation under each option. */
export function ChoiceGroup<T extends string>({
  label,
  value,
  options,
  onChange,
  error,
}: {
  label: string
  value: T | null
  options: { value: T; title: string; description: string }[]
  onChange: (value: T) => void
  error?: string | null
}) {
  return (
    <View style={styles.field}>
      <Text style={[type.label, styles.fieldLabel]}>{label}</Text>
      <View style={styles.choices}>
        {options.map((o) => {
          const on = o.value === value
          return (
            <Pressable
              key={o.value}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
              onPress={() => onChange(o.value)}
              style={({ pressed }) => [
                styles.choice,
                on && styles.choiceOn,
                error && !value ? { borderColor: colors.urgent } : null,
                pressed && { transform: [{ scale: 0.99 }] },
              ]}
            >
              <View style={styles.dot}>{on && <View style={styles.dotOn} />}</View>
              <View style={styles.choiceText}>
                <Text style={[type.bodyStrong, { color: colors.ink }]}>{o.title}</Text>
                <Text style={[type.small, { color: colors.inkMuted }]}>{o.description}</Text>
              </View>
            </Pressable>
          )
        })}
      </View>
      {error ? (
        <Text style={[type.small, styles.fieldError]} accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
    </View>
  )
}

/* ------------------------------------------------------------------ *
 * Telling people what happened
 * ------------------------------------------------------------------ */

/**
 * A message about the screen as a whole. Each tone carries its own mark, so
 * the meaning survives a sunlit windscreen and colour blindness alike.
 */
export function Notice({
  children,
  tone = 'error',
  title,
}: {
  children: ReactNode
  tone?: 'error' | 'info' | 'warn' | 'good'
  title?: string
}) {
  const skin = {
    error: { bg: colors.urgentWash, fg: colors.urgent, mark: '!' },
    warn: { bg: colors.waitWash, fg: colors.wait, mark: '!' },
    good: { bg: colors.doneWash, fg: colors.done, mark: '\u2713' },
    info: { bg: colors.plate, fg: colors.ink, mark: 'i' },
  }[tone]

  return (
    <View
      accessibilityLiveRegion="polite"
      style={[styles.notice, { backgroundColor: skin.bg }]}
    >
      <View style={[styles.noticeMark, { borderColor: skin.fg }]}>
        <Text style={[type.tiny, { color: skin.fg }]}>{skin.mark}</Text>
      </View>
      <View style={styles.noticeText}>
        {title && <Text style={[type.bodyStrong, { color: skin.fg }]}>{title}</Text>}
        {words(children, [
          type.small,
          { color: tone === 'info' ? colors.inkMuted : skin.fg },
        ])}
      </View>
    </View>
  )
}

/** Status as a word and a shape, never a colour on its own. */
export function StatusTag({
  label,
  tone = 'neutral',
}: {
  label: string
  tone?: 'neutral' | 'wait' | 'active' | 'done' | 'urgent'
}) {
  const fg = {
    neutral: colors.inkMuted,
    wait: colors.wait,
    active: colors.ink,
    done: colors.done,
    urgent: colors.urgent,
  }[tone]
  const bg = {
    neutral: colors.page,
    wait: colors.waitWash,
    active: colors.paintWash,
    done: colors.doneWash,
    urgent: colors.urgentWash,
  }[tone]
  return (
    <View style={[styles.tag, { backgroundColor: bg }]}>
      <Text style={[type.tiny, { color: fg }]}>{label}</Text>
    </View>
  )
}

/** An empty screen is an invitation to act, so it says what to do next. */
export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <View style={styles.empty}>
      <View style={styles.emptyMark} />
      <Text style={[type.section, styles.emptyTitle]}>{title}</Text>
      {words(children, [type.small, styles.emptyBody])}
    </View>
  )
}

/** Plate-shaped placeholders, so the page does not jump when data lands. */
export function Loading({ lines = 2 }: { lines?: number }) {
  return (
    <View style={styles.loading} accessibilityRole="progressbar" accessibilityLabel="Loading">
      {Array.from({ length: lines }, (_, i) => (
        <View key={i} style={styles.loadingPlate} />
      ))}
    </View>
  )
}

/* ------------------------------------------------------------------ *
 * Quantity
 * ------------------------------------------------------------------ */

/** A short bar for a quantity against a limit, used in a row. */
export function Bar({ share }: { share: number }) {
  const level = Math.min(100, Math.max(0, share * 100))
  return (
    <View accessibilityElementsHidden style={styles.bar}>
      <View style={[styles.barFill, { width: `${level}%` }]} />
    </View>
  )
}

/* ------------------------------------------------------------------ */

const styles = StyleSheet.create({
  screen: { flex: 1 },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    minHeight: 60,
    paddingHorizontal: space.md,
    backgroundColor: colors.paint,
  },
  headerButton: {
    width: 40,
    height: 40,
    marginLeft: -space.sm,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerButtonDown: { backgroundColor: 'rgba(13,14,17,0.08)' },
  headerTitle: { flex: 1 },

  scroll: { flex: 1 },
  scrollContent: { flexGrow: 1 },
  body: { flex: 1, padding: space.md, gap: space.md },
  bodyPlain: { padding: space.lg, gap: space.md },

  /* The band of paint that runs on behind the first plate. */
  paintRun: {
    position: 'absolute',
    top: -1,
    left: 0,
    right: 0,
    height: 64,
    backgroundColor: colors.paint,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
  },

  plate: {
    padding: space.md + 2,
    borderRadius: radius.xl,
    backgroundColor: colors.plate,
    ...elevation,
  },

  section: { gap: space.sm },
  sectionHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.sm,
  },
  sectionHeading: { color: colors.ink },

  actionSheet: {
    paddingHorizontal: space.md,
    paddingTop: space.md,
    paddingBottom: space.sm,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    backgroundColor: colors.plate,
    shadowColor: '#0D0E11',
    shadowOpacity: 0.1,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: -6 },
    elevation: 12,
  },

  figure: { flexDirection: 'row', alignItems: 'baseline', gap: space.xs + 2 },
  figureValue: { color: colors.ink },
  figureUnit: { color: colors.inkMuted },

  facts: { flexDirection: 'row', flexWrap: 'wrap', rowGap: space.md },
  fact: { minWidth: '48%', flexGrow: 1, flexShrink: 1, gap: 1, paddingRight: space.sm },
  factLabel: { color: colors.inkMuted },
  factValue: { color: colors.ink },

  button: {
    minHeight: HIT,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
    paddingHorizontal: space.lg,
    borderRadius: radius.md,
    borderWidth: 1.5,
  },
  buttonBig: { minHeight: 58, borderRadius: radius.lg },
  buttonLabel: { textAlign: 'center' },

  link: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  linkText: { textDecorationLine: 'underline' },

  list: {
    borderRadius: radius.lg,
    backgroundColor: colors.plate,
    overflow: 'hidden',
    ...elevation,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 64,
    paddingHorizontal: space.md + 2,
    paddingVertical: space.sm + 4,
  },
  rowDivided: { borderTopWidth: 1, borderTopColor: colors.hairline },
  rowGrow: { flex: 1, gap: 1 },
  rowTitle: { color: colors.ink },
  rowSubtitle: { color: colors.inkMuted },
  rowMeta: { color: colors.ink },

  chipsBlock: { gap: space.sm },
  chipsLabel: { color: colors.inkMuted, paddingHorizontal: space.xs },
  chipsLabelOnPaint: { color: colors.ink, paddingHorizontal: space.xs },
  chips: { gap: space.sm, paddingHorizontal: 1, paddingVertical: 1 },
  chip: {
    minHeight: 40,
    justifyContent: 'center',
    paddingHorizontal: space.md,
    borderRadius: radius.pill,
    backgroundColor: colors.plate,
    borderWidth: 1,
    borderColor: colors.hairline,
  },
  chipOn: { backgroundColor: colors.paint, borderColor: colors.ink, borderWidth: 1.5 },
  chipOnInk: { backgroundColor: colors.foreground, borderColor: colors.foreground },

  field: { gap: 6 },
  fieldLabel: { color: colors.ink },
  input: {
    minHeight: HIT,
    paddingHorizontal: space.md,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.control,
    backgroundColor: colors.plate,
    color: colors.ink,
  },
  inputBig: {
    ...type.figure,
    minHeight: 76,
    textAlign: 'center',
    color: colors.ink,
  },
  inputBad: { borderColor: colors.urgent, borderWidth: 2 },
  fieldError: { color: colors.urgent },
  fieldHint: { color: colors.inkMuted },

  choices: { gap: space.sm },
  choice: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space.sm + 2,
    padding: space.md,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.hairline,
    backgroundColor: colors.plate,
  },
  choiceOn: { backgroundColor: colors.paintWash, borderColor: colors.ink },
  choiceText: { flex: 1, gap: 1 },
  dot: {
    width: 22,
    height: 22,
    marginTop: 1,
    borderRadius: radius.pill,
    borderWidth: 1.5,
    borderColor: colors.control,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dotOn: { width: 12, height: 12, borderRadius: radius.pill, backgroundColor: colors.ink },

  notice: {
    flexDirection: 'row',
    gap: space.sm + 2,
    padding: space.md,
    borderRadius: radius.lg,
  },
  noticeMark: {
    width: 20,
    height: 20,
    marginTop: 1,
    borderRadius: radius.pill,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  noticeText: { flex: 1, gap: 2 },

  tag: {
    alignSelf: 'flex-start',
    paddingHorizontal: space.sm,
    paddingVertical: 3,
    borderRadius: radius.pill,
  },

  empty: {
    alignItems: 'center',
    gap: space.sm,
    paddingVertical: space.xl,
    paddingHorizontal: space.lg,
    borderRadius: radius.xl,
    backgroundColor: colors.plate,
    ...elevation,
  },
  emptyMark: {
    width: 44,
    height: 58,
    marginBottom: space.xs,
    borderRadius: radius.md,
    borderWidth: 2,
    borderColor: colors.raised,
    backgroundColor: colors.page,
  },
  emptyTitle: { color: colors.ink, textAlign: 'center' },
  emptyBody: { color: colors.inkMuted, textAlign: 'center' },

  loading: { gap: space.md },
  loadingPlate: {
    height: 104,
    borderRadius: radius.xl,
    backgroundColor: colors.plate,
    opacity: 0.7,
  },

  bar: {
    height: 8,
    borderRadius: radius.pill,
    backgroundColor: colors.raised,
    overflow: 'hidden',
  },
  barFill: { height: '100%', borderRadius: radius.pill, backgroundColor: colors.paint },
})
