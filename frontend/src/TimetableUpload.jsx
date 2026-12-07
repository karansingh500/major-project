import { useEffect, useState } from 'react'
import { apiRequest } from './api.js'
import { getNextBreak, parseTimetableText } from './schedule.js'

const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const emptyClass = () => ({
  day: String(new Date().getDay()),
  start: '09:00',
  end: '10:00',
})

export default function TimetableUpload({ session, onBreakDetected }) {
  const [savedSchedule, setSavedSchedule] = useState([])
  const [draftSchedule, setDraftSchedule] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [isReading, setIsReading] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [progress, setProgress] = useState(0)
  const [recognizedText, setRecognizedText] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    let isCurrent = true
    apiRequest(session, '/api/student/schedule')
      .then((result) => {
        if (isCurrent) {
          setSavedSchedule(result.schedule)
          setDraftSchedule(result.schedule)
        }
      })
      .catch((requestError) => {
        if (isCurrent) {
          setError(requestError instanceof Error ? requestError.message : 'Unable to load your timetable')
        }
      })
      .finally(() => {
        if (isCurrent) setIsLoading(false)
      })
    return () => {
      isCurrent = false
    }
  }, [session])

  useEffect(() => {
    onBreakDetected(getNextBreak(savedSchedule))
  }, [onBreakDetected, savedSchedule])

  async function readTimetable(event) {
    const image = event.target.files?.[0]
    event.target.value = ''
    if (!image) return
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(image.type)) {
      setError('Choose a JPG, PNG, or WEBP image.')
      return
    }
    if (image.size > 10 * 1024 * 1024) {
      setError('The timetable image must be smaller than 10 MB.')
      return
    }

    setError('')
    setMessage('')
    setRecognizedText('')
    setIsReading(true)
    setProgress(0)
    let worker
    try {
      const { createWorker } = await import('tesseract.js')
      worker = await createWorker('eng', 1, {
        logger: (status) => {
          if (status.status === 'recognizing text') {
            setProgress(Math.round(status.progress * 100))
          }
        },
      })
      const result = await worker.recognize(image)
      const parsedSchedule = parseTimetableText(result.data.text)
      setRecognizedText(result.data.text)
      if (parsedSchedule.length > 0) {
        setDraftSchedule(parsedSchedule)
        setMessage(`${parsedSchedule.length} class time${parsedSchedule.length === 1 ? '' : 's'} detected. Review and save your schedule.`)
      } else {
        setMessage('I could not confidently read class rows from this image. Add or correct the class times below, then save.')
      }
    } catch (ocrError) {
      setError(ocrError instanceof Error ? `Could not read the image: ${ocrError.message}` : 'Could not read this timetable image')
    } finally {
      try {
        if (worker) await worker.terminate()
      } catch (cleanupError) {
        setError(cleanupError instanceof Error ? `OCR cleanup failed: ${cleanupError.message}` : 'OCR cleanup failed')
      } finally {
        setIsReading(false)
      }
    }
  }

  function updateClass(index, field, value) {
    setDraftSchedule((current) => current.map((entry, entryIndex) => (
      entryIndex === index
        ? { ...entry, [field]: field === 'day' ? Number(value) : value }
        : entry
    )))
  }

  async function saveSchedule() {
    setError('')
    setMessage('')
    setIsSaving(true)
    try {
      const result = await apiRequest(session, '/api/student/schedule', {
        method: 'PUT',
        body: JSON.stringify({ schedule: draftSchedule }),
      })
      setSavedSchedule(result.schedule)
      setDraftSchedule(result.schedule)
      setMessage('Your class schedule is saved. CampusBite will use today’s next break for meal suggestions.')
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Unable to save your timetable')
    } finally {
      setIsSaving(false)
    }
  }

  const nextBreak = getNextBreak(savedSchedule)
  const validDraft = draftSchedule.every((entry) => entry.start && entry.end && entry.start < entry.end)

  return (
    <section className="timetable-panel" aria-label="Student timetable">
      <div className="timetable-heading">
        <div>
          <strong>Use my class timetable</strong>
          <p>Upload an image. CampusBite reads it in your browser and saves class times, not the image.</p>
        </div>
        {nextBreak && (
          <span className="timetable-break">
            {nextBreak.gapMinutes} min before class
          </span>
        )}
      </div>

      <label className="timetable-upload">
        <span>{isReading ? `Reading image… ${progress}%` : 'Choose timetable image'}</span>
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={readTimetable}
          disabled={isLoading || isReading || isSaving}
        />
      </label>

      {isLoading ? (
        <p className="timetable-message" role="status">Loading saved class times…</p>
      ) : (
        <>
          <div className="timetable-classes">
            {draftSchedule.map((entry, index) => (
              <div className="timetable-class" key={`${index}-${entry.day}-${entry.start}`}>
                <label>
                  <span className="sr-only">Day for class {index + 1}</span>
                  <select value={entry.day} onChange={(event) => updateClass(index, 'day', event.target.value)}>
                    {days.map((day, dayIndex) => <option value={dayIndex} key={day}>{day}</option>)}
                  </select>
                </label>
                <label>
                  <span className="sr-only">Class {index + 1} starts</span>
                  <input type="time" value={entry.start} onChange={(event) => updateClass(index, 'start', event.target.value)} />
                </label>
                <span>to</span>
                <label>
                  <span className="sr-only">Class {index + 1} ends</span>
                  <input type="time" value={entry.end} onChange={(event) => updateClass(index, 'end', event.target.value)} />
                </label>
                <button
                  type="button"
                  className="timetable-remove"
                  onClick={() => setDraftSchedule((current) => current.filter((_, entryIndex) => entryIndex !== index))}
                  aria-label={`Remove class time ${index + 1}`}
                >
                  Remove
                </button>
              </div>
            ))}
          </div>
          <div className="timetable-actions">
            <button type="button" className="timetable-secondary" onClick={() => setDraftSchedule((current) => [...current, emptyClass()])} disabled={draftSchedule.length >= 100}>
              Add class time
            </button>
            <button type="button" className="timetable-save" onClick={saveSchedule} disabled={isSaving || isReading || !validDraft}>
              {isSaving ? 'Saving…' : 'Save schedule'}
            </button>
          </div>
        </>
      )}

      {message && <p className="timetable-message" role="status">{message}</p>}
      {error && <p className="ai-error" role="alert">{error}</p>}
      {recognizedText && (
        <details className="timetable-recognition">
          <summary>Review text read from the image</summary>
          <pre>{recognizedText}</pre>
        </details>
      )}
      {savedSchedule.length > 0 && !nextBreak && !isLoading && (
        <p className="timetable-message">No upcoming break was found for today. You can still set the break time manually below.</p>
      )}
    </section>
  )
}
