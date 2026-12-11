import { create } from 'zustand'
import { persist } from 'zustand/middleware'

const DEFAULT_TASKS = [
  { id: 'identity', title: 'Check company legal details', done: false },
  { id: 'evidence', title: 'Prepare quality certification evidence', done: false },
  { id: 'review', title: 'Review the supplier portfolio', done: false },
]

// Shared across workspace pages; persisted to localStorage for full C-R-U-D across reloads.
export const useTaskStore = create(
  persist(
    (set) => ({
      tasks: DEFAULT_TASKS,
      addTask(title) {
        const trimmed = title.trim()
        if (!trimmed || trimmed.length > 120) return false
        set((state) => ({ tasks: [...state.tasks, { id: crypto.randomUUID(), title: trimmed, done: false }] }))
        return true
      },
      editTask(id, nextTitle) {
        const trimmed = nextTitle.trim()
        if (!trimmed || trimmed.length > 120) return false
        set((state) => ({
          tasks: state.tasks.map((task) => (task.id === id ? { ...task, title: trimmed } : task)),
        }))
        return true
      },
      toggleTask(id) {
        set((state) => ({
          tasks: state.tasks.map((task) => (task.id === id ? { ...task, done: !task.done } : task)),
        }))
      },
      removeTask(id) {
        set((state) => ({ tasks: state.tasks.filter((task) => task.id !== id) }))
      },
    }),
    { name: 'supify_workspace_tasks' },
  ),
)
