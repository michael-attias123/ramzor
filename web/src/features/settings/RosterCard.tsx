import { Section } from '@/components/ui/Section'
import { useStudents } from '@/features/class/hooks'

export function RosterCard() {
  const students = useStudents()
  const list = students.data ?? []
  return (
    <Section
      title="תלמידי הכיתה"
      description={<>הרשימה מתעדכנת מהקבצים שמעלים. <span className="num">{list.length}</span> תלמידים.</>}
    >
      {students.isPending ? (
        <p className="text-ink-2">טוען…</p>
      ) : list.length === 0 ? (
        <p className="text-ink-2">התלמידים יופיעו כאן אחרי העלאת השבוע הראשון.</p>
      ) : (
        <ul className="grid gap-x-6 gap-y-1 sm:grid-cols-2">
          {list.map((s) => (
            <li key={s.id} className="truncate py-1" title={s.full_name}>{s.full_name}</li>
          ))}
        </ul>
      )}
    </Section>
  )
}
