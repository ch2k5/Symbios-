import type { BottomTabBarProps } from '@react-navigation/bottom-tabs'
import type { ComponentType } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { DOCK, colors, radius, space, type } from '../theme'

type IconProps = { size?: number; color?: string }

/**
 * The dock.
 *
 * Three or four places, always on screen, always in the same order. The
 * chosen one gets the paint: a yellow pill behind its icon, which is the
 * single clearest "you are here" a phone can give, and it needs no colour
 * vision to read because the label goes bold at the same time.
 */
export function Dock({ state, descriptors, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets()

  return (
    <View
      accessibilityRole="tablist"
      style={[styles.dock, { paddingBottom: insets.bottom }]}
    >
      {state.routes.map((route, index) => {
        const { options } = descriptors[route.key]
        const focused = state.index === index
        const label =
          typeof options.tabBarLabel === 'string'
            ? options.tabBarLabel
            : (options.title ?? route.name)
        const Icon = (options as { tabBarIcon?: unknown }).tabBarIcon as
          | ComponentType<IconProps>
          | undefined

        const press = () => {
          const event = navigation.emit({
            type: 'tabPress',
            target: route.key,
            canPreventDefault: true,
          })
          if (!focused && !event.defaultPrevented) {
            // The dock is generic over every tab list, so the names are only
            // known at runtime here.
            ;(navigation.navigate as (n: string, p?: object) => void)(
              route.name,
              route.params,
            )
          }
        }

        return (
          <Pressable
            key={route.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: focused }}
            accessibilityLabel={label}
            onPress={press}
            onLongPress={() =>
              navigation.emit({ type: 'tabLongPress', target: route.key })
            }
            style={styles.tab}
          >
            <View style={[styles.pill, focused && styles.pillOn]}>
              {Icon && (
                <Icon size={21} color={focused ? colors.ink : colors.inkMuted} />
              )}
            </View>
            <Text
              numberOfLines={1}
              style={[
                focused ? styles.labelOn : styles.label,
                { color: focused ? colors.ink : colors.inkMuted },
              ]}
            >
              {label}
            </Text>
          </Pressable>
        )
      })}
    </View>
  )
}

const styles = StyleSheet.create({
  dock: {
    flexDirection: 'row',
    backgroundColor: colors.plate,
    borderTopWidth: 1,
    borderTopColor: colors.hairline,
  },
  tab: {
    flex: 1,
    minHeight: DOCK,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    paddingTop: space.sm,
    paddingBottom: 6,
  },
  pill: {
    width: 54,
    height: 28,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pillOn: { backgroundColor: colors.paint },
  label: { ...type.tiny, fontFamily: 'Roboto_400Regular' },
  labelOn: { ...type.tiny, fontFamily: 'Roboto_700Bold' },
})
