import { StatusBar } from 'expo-status-bar'
import { useCallback, useEffect, useRef, useState } from 'react'
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  SafeAreaView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native'
import { api, BASE_URL, type Item, type TaskStatus } from './src/api'

export default function App() {
  const [items, setItems] = useState<Item[]>([])
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [task, setTask] = useState<TaskStatus | null>(null)
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null)

  const refresh = useCallback(async () => {
    try {
      setItems(await api.listItems())
      setError(null)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    void refresh()
    return () => {
      if (pollRef.current) clearInterval(pollRef.current)
    }
  }, [refresh])

  async function onCreate() {
    if (!name.trim()) return
    try {
      await api.createItem({
        name: name.trim(),
        description: description.trim() || undefined,
      })
      setName('')
      setDescription('')
      await refresh()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }

  async function onReport(itemId: number) {
    try {
      const { task_id } = await api.enqueueReport(itemId)
      setTask({ task_id, state: 'PENDING', result: null })
      if (pollRef.current) clearInterval(pollRef.current)
      pollRef.current = setInterval(async () => {
        const status = await api.taskStatus(task_id)
        setTask(status)
        if (status.state === 'SUCCESS' || status.state === 'FAILURE') {
          if (pollRef.current) clearInterval(pollRef.current)
          pollRef.current = null
        }
      }, 1000)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar style="auto" />
      <View style={styles.container}>
        <Text style={styles.title}>Symbios</Text>
        <Text style={styles.subtitle}>{BASE_URL}</Text>

        {error ? <Text style={styles.error}>API error: {error}</Text> : null}

        <View style={styles.form}>
          <TextInput
            style={styles.input}
            value={name}
            onChangeText={setName}
            placeholder="Name"
            placeholderTextColor="#9ca3af"
          />
          <TextInput
            style={styles.input}
            value={description}
            onChangeText={setDescription}
            placeholder="Description (optional)"
            placeholderTextColor="#9ca3af"
          />
          <Pressable style={styles.button} onPress={onCreate}>
            <Text style={styles.buttonText}>Create item</Text>
          </Pressable>
        </View>

        {task ? (
          <View style={styles.task}>
            <Text style={styles.taskText}>
              Task {task.task_id.slice(0, 8)} — {task.state}
            </Text>
            {task.result != null ? (
              <Text style={styles.taskResult}>{JSON.stringify(task.result)}</Text>
            ) : null}
          </View>
        ) : null}

        {loading ? (
          <ActivityIndicator style={{ marginTop: 24 }} />
        ) : (
          <FlatList
            data={items}
            keyExtractor={(item) => String(item.id)}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={() => {
                  setRefreshing(true)
                  void refresh()
                }}
              />
            }
            ListEmptyComponent={<Text style={styles.empty}>No items yet.</Text>}
            renderItem={({ item }) => (
              <View style={styles.row}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowTitle}>{item.name}</Text>
                  {item.description ? (
                    <Text style={styles.rowDesc}>{item.description}</Text>
                  ) : null}
                </View>
                <Pressable
                  style={styles.smallButton}
                  onPress={() => onReport(item.id)}
                >
                  <Text style={styles.buttonText}>Report</Text>
                </Pressable>
              </View>
            )}
          />
        )}
      </View>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#fff' },
  container: { flex: 1, paddingHorizontal: 20, paddingTop: 16 },
  title: { fontSize: 32, fontWeight: '700', color: '#08060d' },
  subtitle: { fontSize: 12, color: '#6b7280', marginBottom: 20 },
  error: {
    backgroundColor: '#fee2e2',
    color: '#991b1b',
    padding: 12,
    borderRadius: 8,
    marginBottom: 16,
  },
  form: { gap: 8, marginBottom: 20 },
  input: {
    borderWidth: 1,
    borderColor: '#d1d5db',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: '#08060d',
  },
  button: {
    backgroundColor: '#4f46e5',
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: 'center',
  },
  smallButton: {
    backgroundColor: '#4f46e5',
    borderRadius: 8,
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  buttonText: { color: '#fff', fontWeight: '600' },
  task: {
    backgroundColor: '#eef2ff',
    padding: 12,
    borderRadius: 8,
    marginBottom: 16,
  },
  taskText: { color: '#3730a3', fontWeight: '600' },
  taskResult: { color: '#3730a3', fontSize: 12, marginTop: 4 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#e5e7eb',
  },
  rowTitle: { fontSize: 16, fontWeight: '600', color: '#08060d' },
  rowDesc: { fontSize: 13, color: '#6b7280' },
  empty: { color: '#6b7280', marginTop: 24, textAlign: 'center' },
})
