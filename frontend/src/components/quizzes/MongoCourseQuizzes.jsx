import { useCallback, useEffect, useMemo, useState } from "react";
import { isMongoId, teacherQuizzes, studentQuizzes, saveTeacherQuiz, publishTeacherQuiz, removeTeacherQuiz, submitStudentAttempt, startStudentAttempt } from "../../utils/mongoQuizApi";
import "./MongoCourseQuizzes.css";
const randomId = () => crypto.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`;
const blankQuestion = () => ({ id: randomId(), prompt: "", options: ["", "", "", ""], correct: 0 });
const blankQuiz = () => ({ title: "", passingScore: 60, timeLimit: 0, questions: [blankQuestion()] });
const friendly = error => error?.message || "Something went wrong. Please try again.";

function TeacherMongoQuizzes({ courses }) {
  const validCourses = useMemo(() => courses.filter(c => isMongoId(c.id || c._id)), [courses]);
  const [courseId, setCourseId] = useState("");
  const selected = validCourses.find(c => String(c.id || c._id) === courseId) || validCourses[0];
  const id = String(selected?.id || selected?._id || "");
  const [rows, setRows] = useState([]);
  const [editing, setEditing] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const refresh = useCallback(async () => {
    if (!id) { setRows([]); return; }
    try { const data = await teacherQuizzes(id); setRows(data.quizzes || []); setMessage(""); }
    catch(error) { setRows([]); setMessage(friendly(error)); }
  }, [id]);
  useEffect(() => { void refresh(); setEditing(null); }, [refresh]);
  const updateQuestion = (index, patch) => setEditing(prev => ({ ...prev, questions: prev.questions.map((q, i) => i === index ? { ...q, ...patch } : q) }));
  const action = async fn => { setBusy(true); setMessage(""); try { await fn(); await refresh(); } catch(error) { setMessage(friendly(error)); } finally { setBusy(false); } };
  const save = () => action(async () => {
    await saveTeacherQuiz(id, { ...editing, id: editing.id, questions: editing.questions.map(q => ({...q, prompt: q.prompt.trim(), options: q.options.map(o => o.trim()), correct: Number(q.correct) })) });
    setEditing(null);
  });
  return <div className="edc-mq">
    <header><h2>Course Quizzes</h2><p>Create quizzes for your MongoDB courses. Only enrolled students of approved courses can access published quizzes.</p></header>
    {!validCourses.length ? <p>No MongoDB courses found yet. Create a course in My Courses first.</p> : <>
      <div className="edc-mq-toolbar"><label>Course <select value={id} onChange={e => setCourseId(e.target.value)}>{validCourses.map(c => <option key={String(c.id || c._id)} value={String(c.id || c._id)}>{c.title}</option>)}</select></label><button onClick={() => setEditing(blankQuiz())}>+ Create Quiz</button></div>
      {message && <p role="alert" className="edc-mq-message">{message}</p>}
      {editing && <section className="edc-mq-panel"><h3>{editing.id ? "Edit Quiz" : "Create Quiz"}</h3>
        <label>Quiz Title <input value={editing.title} maxLength={160} onChange={e => setEditing(p => ({...p, title: e.target.value}))}/></label>
        <div className="edc-mq-pair"><label>Passing Score (%) <input type="number" min="0" max="100" value={editing.passingScore} onChange={e => setEditing(p => ({...p, passingScore: Number(e.target.value)}))}/></label><label>Time Limit (minutes; 0 = untimed) <input type="number" min="0" max="180" value={editing.timeLimit} onChange={e => setEditing(p => ({...p, timeLimit: Number(e.target.value)}))}/></label></div>
        {editing.questions.map((q, i) => <div key={q.id || i} className="edc-mq-question"><div className="edc-mq-toolbar"><strong>Question {i+1}</strong><button type="button" disabled={editing.questions.length === 1} onClick={() => setEditing(p => ({...p,questions:p.questions.filter((_, index) => index!==i)}))}>Remove</button></div><label>Question <input value={q.prompt} onChange={e => updateQuestion(i, {prompt:e.target.value})}/></label>{q.options.map((opt, optI) => <label key={optI}>Option {optI+1} <input value={opt} onChange={e => updateQuestion(i,{options:q.options.map((o,j)=>j===optI?e.target.value:o)})}/></label>)}<label>Correct option <select value={q.correct} onChange={e=>updateQuestion(i,{correct:Number(e.target.value)})}>{[0,1,2,3].map(n=><option key={n} value={n}>Option {n+1}</option>)}</select></label></div>)}
        <div className="edc-mq-toolbar"><button type="button" onClick={() => setEditing(p => ({...p,questions:[...p.questions,blankQuestion()]}))}>+ Add Question</button><button disabled={busy} onClick={save}>Save Quiz</button><button type="button" onClick={() => setEditing(null)}>Cancel</button></div></section>}
      {rows.length ? rows.map(q => <article key={q.id || q._id} className="edc-mq-panel"><div className="edc-mq-toolbar"><div><h3>{q.title}</h3><p>{q.questions?.length || 0} questions · {q.passingScore}% pass · {q.published ? "Published" : "Draft"}</p></div><button disabled={busy} onClick={() => setEditing({ ...q, id: q.id || q._id })}>Edit</button><button disabled={busy} onClick={() => action(() => publishTeacherQuiz(id, q.id || q._id, !q.published))}>{q.published ? "Unpublish" : "Publish"}</button><button disabled={busy} onClick={() => { if(window.confirm(`Delete ${q.title}?`)) void action(() => removeTeacherQuiz(id, q.id || q._id)); }}>Delete</button></div></article>) : <p>No quizzes saved for this course.</p>}
    </>}
  </div>;
}

function StudentMongoQuizzes({ courses }) {
  const validCourses = useMemo(
    () => courses.filter(c => isMongoId(c.id || c._id)),
    [courses]
  );

  const [records, setRecords] = useState([]);
  const [message, setMessage] = useState("");
  const [selected, setSelected] = useState(null);
  const [answers, setAnswers] = useState({});
  const [result, setResult] = useState(null);
  const [sessionId, setSessionId] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [expiresAt, setExpiresAt] = useState(null);
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const remaining = expiresAt
    ? Math.max(0, Math.ceil((new Date(expiresAt).getTime() - now) / 1000))
    : null;

  const formatTime = seconds =>
    `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

  const refresh = useCallback(async () => {
    if (!validCourses.length) {
      setRecords([]);
      setLoading(false);
      return;
    }

    setLoading(true);

    try {
      const settled = await Promise.allSettled(
        validCourses.map(c => studentQuizzes(c.id || c._id))
      );

      setRecords(
        settled.flatMap((out, i) =>
          out.status === "fulfilled"
            ? (out.value.quizzes || []).map(q => ({
                ...q,
                course: validCourses[i]
              }))
            : []
        )
      );
    } finally {
      setLoading(false);
    }
  }, [validCourses]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const begin = async quiz => {
    setBusy(true);
    setMessage("");

    try {
      const session = await startStudentAttempt(
        quiz.courseId,
        quiz.id || quiz._id
      );

      setSelected(quiz);
      setAnswers({});
      setResult(null);
      setSessionId(session.sessionId);
      setExpiresAt(session.expiresAt);
      setNow(Date.now());
    } catch (error) {
      setMessage(friendly(error));
    } finally {
      setBusy(false);
    }
  };

  const submit = async () => {
    if (!selected || busy || result) return;

    setBusy(true);
    setMessage("");

    try {
      const data = await submitStudentAttempt(
        selected.courseId,
        selected.id || selected._id,
        {
          sessionId,
          revision: selected.revision,
          answers
        }
      );

      setResult(data.attempt);
      await refresh();
    } catch (error) {
      setMessage(friendly(error));
    } finally {
      setBusy(false);
    }
  };

  const goBack = () => {
    setSelected(null);
    setResult(null);
    setAnswers({});
    setMessage("");
    setSessionId("");
    setExpiresAt(null);
  };

  const totalQuestions = selected?.questions?.length || 0;
  const answeredCount = Object.keys(answers).length;
  const progress = totalQuestions
    ? Math.round((answeredCount / totalQuestions) * 100)
    : 0;

  return (
    <div className="edc-mq edc-mq-student">
     <header className="edc-mqs-header">
  <div>
    <h2>Course Quizzes</h2>
    <p>Test your knowledge and track your learning progress.</p>
  </div>
</header>

      {message && (
        <p role="alert" className="edc-mq-message">
          {message}
        </p>
      )}

      {!selected ? (
        <>
          <div className="edc-mqs-overview">
            <div>
              <span className="edc-mqs-eyebrow">YOUR QUIZ LIBRARY</span>
              <h3>Ready to test your skills?</h3>
              <p>
                Attempt published quizzes from your enrolled
                and approved courses.
              </p>
            </div>

            <div className="edc-mqs-overview-count">
              <strong>{records.length}</strong>
              <span>Available Quizzes</span>
            </div>
          </div>

          <div className="edc-mqs-section-title">
            <div>
              <h3>Available Quizzes</h3>
              <p>Select a quiz to begin your assessment.</p>
            </div>
            <span className="edc-mqs-count">
              {records.length} Quizzes
            </span>
          </div>

          {loading ? (
            <div className="edc-mqs-empty">
              Loading your quizzes...
            </div>
          ) : records.length ? (
            <div className="edc-mqs-grid">
              {records.map((quiz, index) => (
                <article
                  key={`${quiz.courseId}-${quiz.id || quiz._id}`}
                  className="edc-mqs-card"
                >
                  <div className="edc-mqs-card-top">
                    <div className="edc-mqs-card-icon">
                      {String(index + 1).padStart(2, "0")}
                    </div>
                    <span className="edc-mqs-status">
                      Published
                    </span>
                  </div>

                  <h3>{quiz.title}</h3>

                  <p className="edc-mqs-course-name">
                    {quiz.course?.title || "Course"}
                  </p>

                  <div className="edc-mqs-card-details">
                    <span>
                      <strong>{quiz.questions?.length || 0}</strong>
                      Questions
                    </span>

                    <span>
                      <strong>
                        {Number(quiz.timeLimit) > 0
                          ? `${quiz.timeLimit} min`
                          : "Unlimited"}
                      </strong>
                      Duration
                    </span>

                    <span>
                      <strong>{quiz.attempts?.length || 0}</strong>
                      Attempts
                    </span>
                  </div>

                  <div className="edc-mqs-card-bottom">
                    <span className="edc-mqs-pass-score">
                      Passing Score: {quiz.passingScore ?? 60}%
                    </span>

                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void begin(quiz)}
                      className="edc-mqs-primary"
                    >
                      {busy ? "Opening..." : "Start Quiz →"}
                    </button>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <div className="edc-mqs-empty">
              <div className="edc-mqs-empty-icon">✦</div>
              <h3>No Quizzes Available</h3>
              <p>
                Published quizzes will appear here when
                they become available for your enrolled courses.
              </p>
            </div>
          )}
        </>
      ) : (
        <div className="edc-mqs-attempt-page">
          <button
            type="button"
            className="edc-mqs-back"
            onClick={goBack}
          >
            ← Back to Quizzes
          </button>

          <div className="edc-mqs-attempt-header">
            <div>
              <span className="edc-mqs-eyebrow">
                COURSE ASSESSMENT
              </span>
              <h2>{selected.title}</h2>
              <p>{selected.course?.title}</p>
            </div>

            {!result && (
              <div className={`edc-mqs-timer ${
                remaining !== null && remaining <= 60
                  ? "warning"
                  : ""
              }`}>
                <span>TIME REMAINING</span>
                <strong>
                  {remaining === null
                    ? "Untimed"
                    : formatTime(remaining)}
                </strong>
              </div>
            )}
          </div>

          {result ? (
            <section className="edc-mqs-result">
              <div className="edc-mqs-result-icon">
                {result.passed ? "✓" : "!"}
              </div>

              <span className="edc-mqs-eyebrow">
                QUIZ COMPLETED
              </span>

              <h2>
                {result.passed
                  ? "Congratulations!"
                  : "Keep Learning!"}
              </h2>

              <p>Your quiz result has been saved.</p>

              <div className="edc-mqs-result-score">
                {result.percentage}%
              </div>

              <span className={`edc-mqs-result-badge ${
                result.passed ? "passed" : "failed"
              }`}>
                {result.passed ? "Passed" : "Not Passed"}
              </span>

              <p>
                You answered {result.correct} out of
                {" "}{result.total} questions correctly.
              </p>

              <div className="edc-mqs-result-actions">
                <button
                  type="button"
                  className="edc-mqs-secondary"
                  onClick={goBack}
                >
                  Back to Quizzes
                </button>

                <button
                  type="button"
                  className="edc-mqs-primary"
                  disabled={busy}
                  onClick={() => void begin(selected)}
                >
                  Retake Quiz →
                </button>
              </div>
            </section>
          ) : (
            <>
              <div className="edc-mqs-progress-card">
                <div className="edc-mqs-progress-top">
                  <strong>Quiz Progress</strong>
                  <span>
                    {answeredCount} of {totalQuestions} Answered
                  </span>
                </div>

                <div className="edc-mqs-progress-track">
                  <div style={{ width: `${progress}%` }} />
                </div>

                <small>{progress}% Completed</small>
              </div>

              <div className="edc-mqs-questions">
                {selected.questions.map((question, i) => (
                  <section
                    key={question.id || i}
                    className="edc-mqs-question-card"
                  >
                    <div className="edc-mqs-question-top">
                      <span>QUESTION {i + 1}</span>
                      <span>Multiple Choice</span>
                    </div>

                    <h3>{question.prompt}</h3>

                    <div className="edc-mqs-options">
                      {question.options.map((option, j) => (
                        <label
                          key={j}
                          className={`edc-mqs-option ${
                            answers[i] === j ? "selected" : ""
                          }`}
                        >
                          <input
                            type="radio"
                            name={`question-${i}`}
                            checked={answers[i] === j}
                            disabled={
                              busy ||
                              (selected.timeLimit > 0 &&
                                remaining === 0)
                            }
                            onChange={() =>
                              setAnswers(prev => ({
                                ...prev,
                                [i]: j
                              }))
                            }
                          />

                          <span className="edc-mqs-option-letter">
                            {String.fromCharCode(65 + j)}
                          </span>

                          <span className="edc-mqs-option-text">
                            {option}
                          </span>

                          <span className="edc-mqs-option-check">
                            {answers[i] === j ? "✓" : ""}
                          </span>
                        </label>
                      ))}
                    </div>
                  </section>
                ))}
              </div>

              <div className="edc-mqs-submit-bar">
                <div>
                  <strong>
                    {answeredCount}/{totalQuestions} Questions Answered
                  </strong>
                  <p>Review your answers before submitting.</p>
                </div>

                <button
                  type="button"
                  className="edc-mqs-primary"
                  disabled={
                    busy ||
                    (selected.timeLimit > 0 &&
                      remaining === 0)
                  }
                  onClick={() => void submit()}
                >
                  {busy ? "Submitting..." : "Submit Quiz →"}
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
export default function MongoCourseQuizzes({ role, courses = [] }) {
  return role === "teacher" ? <TeacherMongoQuizzes courses={courses}/> : <StudentMongoQuizzes courses={courses}/>;
}
