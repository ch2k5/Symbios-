import {
  Roboto_400Regular,
  Roboto_500Medium,
  Roboto_700Bold,
  useFonts,
} from '@expo-google-fonts/roboto'
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs'
import {
  NavigationContainer,
  type InitialState,
  type Theme,
} from '@react-navigation/native'
import { createNativeStackNavigator } from '@react-navigation/native-stack'
import { StatusBar } from 'expo-status-bar'
import {
  ClipboardList,
  House,
  MapPin,
  Navigation,
  Search,
  User,
} from 'lucide-react-native'
import { useEffect, useState } from 'react'
import { ActivityIndicator, StyleSheet, View } from 'react-native'
import { SafeAreaProvider } from 'react-native-safe-area-context'

import { AuthProvider, useAuth } from './src/auth'
import { Dock } from './src/components/Dock'
import { navState } from './src/navState'
import type {
  AppStackParamList,
  AuthStackParamList,
  TabParamList,
} from './src/navigation'
import { AccountScreen } from './src/screens/AccountScreen'
import AvailableWorkScreen from './src/screens/AvailableWorkScreen'
import { CodeScreen } from './src/screens/CodeScreen'
import { CommissionDetailScreen } from './src/screens/CommissionDetailScreen'
import { CommissionFormScreen } from './src/screens/CommissionFormScreen'
import { CommissionsScreen } from './src/screens/CommissionsScreen'
import DriveScreen from './src/screens/DriveScreen'
import { HomeScreen } from './src/screens/HomeScreen'
import JobDetailScreen from './src/screens/JobDetailScreen'
import { LocationFormScreen } from './src/screens/LocationFormScreen'
import { LocationsScreen } from './src/screens/LocationsScreen'
import { LoginScreen } from './src/screens/LoginScreen'
import { MyRouteScreen } from './src/screens/MyRouteScreen'
import { PendingReviewScreen } from './src/screens/PendingReviewScreen'
import { RejectedScreen } from './src/screens/RejectedScreen'
import { SignupScreen } from './src/screens/SignupScreen'
import { WelcomeScreen } from './src/screens/WelcomeScreen'
import { colors, font } from './src/theme'

const AuthStack = createNativeStackNavigator<AuthStackParamList>()
const AppStack = createNativeStackNavigator<AppStackParamList>()
const Tabs = createBottomTabNavigator<TabParamList>()

const navTheme: Theme = {
  dark: false,
  colors: {
    primary: colors.ink,
    background: colors.page,
    card: colors.plate,
    text: colors.ink,
    border: colors.hairline,
    notification: colors.urgent,
  },
  fonts: {
    regular: { fontFamily: font.regular, fontWeight: '400' },
    medium: { fontFamily: font.medium, fontWeight: '500' },
    bold: { fontFamily: font.bold, fontWeight: '700' },
    heavy: { fontFamily: font.bold, fontWeight: '700' },
  },
}

function Splash({ dark = false }: { dark?: boolean }) {
  return (
    <View
      style={[
        styles.splash,
        { backgroundColor: dark ? colors.foreground : colors.paint },
      ]}
    >
      <ActivityIndicator size="large" color={dark ? colors.paint : colors.ink} />
    </View>
  )
}

/**
 * The dock, built for whichever job the signed-in person does.
 *
 * Only the tabs for that role are mounted, so a collector never has a Sites
 * tab sitting there doing nothing and an owner is never shown a route.
 */
function RoleTabs() {
  const { account } = useAuth()
  const owner = account?.role === 'site_owner'

  return (
    <Tabs.Navigator
      tabBar={(props) => <Dock {...props} />}
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colors.page } }}
    >
      {owner ? (
        <>
          <Tabs.Screen
            name="Home"
            component={HomeScreen}
            options={{ title: 'Home', tabBarIcon: House }}
          />
          <Tabs.Screen
            name="Commissions"
            component={CommissionsScreen}
            options={{ title: 'Collections', tabBarIcon: ClipboardList }}
          />
          <Tabs.Screen
            name="Locations"
            component={LocationsScreen}
            options={{ title: 'Sites', tabBarIcon: MapPin }}
          />
        </>
      ) : (
        <>
          <Tabs.Screen
            name="AvailableWork"
            component={AvailableWorkScreen}
            options={{ title: 'Find work', tabBarIcon: Search }}
          />
          <Tabs.Screen
            name="MyRoute"
            component={MyRouteScreen}
            options={{ title: 'My route', tabBarIcon: Navigation }}
          />
        </>
      )}
      <Tabs.Screen
        name="Account"
        component={AccountScreen}
        options={{ title: 'Account', tabBarIcon: User }}
      />
    </Tabs.Navigator>
  )
}

/**
 * The container, held back until we know whether there is a session.
 *
 * The saved position only makes sense against the navigator that was showing
 * when it was saved, so it is handed back only to a signed-in app. Restoring a
 * signed-out one into "Drive" would be a state React Navigation cannot build.
 */
function Shell() {
  const { loading, token, account } = useAuth()
  const [restoring, setRestoring] = useState(true)
  const [saved, setSaved] = useState<InitialState | undefined>(undefined)

  useEffect(() => {
    let cancelled = false
    void navState.load().then((state) => {
      if (cancelled) return
      setSaved(state as InitialState | undefined)
      setRestoring(false)
    })
    return () => {
      cancelled = true
    }
  }, [])

  if (loading || restoring) return <Splash />
  const signedIn = Boolean(token && account)

  return (
    <NavigationContainer
      theme={navTheme}
      initialState={signedIn ? saved : undefined}
      onStateChange={(state) => void navState.save(state)}
    >
      <Routes />
    </NavigationContainer>
  )
}

function Routes() {
  const { token, account } = useAuth()

  if (!token || !account) {
    return (
      <AuthStack.Navigator
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.page },
        }}
      >
        <AuthStack.Screen name="Welcome" component={WelcomeScreen} />
        <AuthStack.Screen name="Login" component={LoginScreen} />
        <AuthStack.Screen name="Signup" component={SignupScreen} />
        <AuthStack.Screen name="Code" component={CodeScreen} />
      </AuthStack.Navigator>
    )
  }

  // is_active decides what the account may actually reach.
  const rejected = account.review_status === 'rejected'
  const initial: keyof AppStackParamList = account.is_active
    ? 'Tabs'
    : rejected
      ? 'Rejected'
      : 'PendingReview'

  return (
    <AppStack.Navigator
      key={initial}
      initialRouteName={initial}
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.page },
      }}
    >
      {account.is_active ? (
        <>
          <AppStack.Screen name="Tabs" component={RoleTabs} />
          {account.role === 'site_owner' ? (
            <>
              <AppStack.Screen name="LocationForm" component={LocationFormScreen} />
              <AppStack.Screen name="CommissionForm" component={CommissionFormScreen} />
              <AppStack.Screen name="CommissionDetail" component={CommissionDetailScreen} />
            </>
          ) : (
            <>
              <AppStack.Screen name="JobDetail" component={JobDetailScreen} />
              <AppStack.Screen name="Drive" component={DriveScreen} />
            </>
          )}
        </>
      ) : rejected ? (
        <AppStack.Screen name="Rejected" component={RejectedScreen} />
      ) : (
        <AppStack.Screen name="PendingReview" component={PendingReviewScreen} />
      )}
    </AppStack.Navigator>
  )
}

export default function App() {
  const [fontsLoaded] = useFonts({
    Roboto_400Regular,
    Roboto_500Medium,
    Roboto_700Bold,
  })

  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      {fontsLoaded ? (
        <AuthProvider>
          <Shell />
        </AuthProvider>
      ) : (
        <Splash />
      )}
    </SafeAreaProvider>
  )
}

const styles = StyleSheet.create({
  splash: { flex: 1, alignItems: 'center', justifyContent: 'center' },
})
