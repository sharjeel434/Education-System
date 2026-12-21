import { enrollContent } from "../../utils/contentApi";
import { apiFetch } from "../../utils/api";
import { useEffect, useMemo, useState } from "react";
import { BookOpen, Download, ExternalLink, Heart, Search, Send, Star, UserRound, X } from "lucide-react";
import { createBookSystemId, getBookReviews, getPublishedBooks, isBookPurchased, loadBookFile, saveBookReview } from "../../utils/books";
import { createAdminSupportRequest } from "../admin/adminData";
import { getStudentAcademicSubjects, INTERMEDIATE_STREAMS, normalizeRecommendationText } from "../../utils/studentRecommendations";
import { getReviews } from "../../utils/courseReviews";
import ReportAction from "../moderation/ReportAction";
import { MODERATION_VISIBILITY_EVENT } from "../../utils/moderationVisibility";
import "./books.css";

const tokens = (value) => (Array.isArray(value) ? value : [value]).flatMap((item) => String(item || "").split(/[,;\n]+/)).map((item) => item.trim()).filter(Boolean);
const average = (values) => values.length ? values.reduce((sum, item) => sum + Number(item), 0) / values.length : null;
function teacherFocusFor(profile) {
  const focus = {
    educationLevel: profile.teachingEducationLevel || "",
    classNumber: profile.teachingClassNumber || "",
    intermediateYear: profile.teachingIntermediateYear || "",
    stream: profile.teachingStream || "",
    degreeLevel: profile.teachingDegreeLevel || "",
    program: profile.teachingProgram || "",
  };
  const levelNames = { school: "School", intermediate: "College / Intermediate", university: "University", online: "Interest / Online Courses" };
  const streamName = INTERMEDIATE_STREAMS.find(([key]) => key === focus.stream)?.[1] || "";
  const program = focus.program || (focus.educationLevel === "school" && focus.classNumber ? `Class ${focus.classNumber}` : "");
  const yearName = focus.intermediateYear === "2" ? "2nd Year" : focus.intermediateYear === "1" ? "1st Year" : "";
  const details = focus.educationLevel === "intermediate" ? [yearName, streamName].filter(Boolean).join(" · ") : focus.educationLevel === "university" && focus.degreeLevel ? focus.degreeLevel.toUpperCase() : "";
  return {
    label: [levelNames[focus.educationLevel], details, program].filter(Boolean).join(" · ") || "Not selected",
    educationLevel: focus.educationLevel,
    program,
    subjects: getStudentAcademicSubjects(focus),
  };
}
const educationCategory = (value) => {
  const level = normalizeRecommendationText(value);
  if (level.includes("school")) return "school";
  if (level.includes("college") || level.includes("intermediate")) return "intermediate";
  if (level.includes("university") || level.includes("bachelor") || level.includes("bs ") || level === "bs" || level.includes("master") || level.includes("phd") || level.includes("mphil")) return "university";
  if (level.includes("online") || level.includes("interest") || level.includes("youtube")) return "interest";
  return level;
};

export default function BookTeacherHub({ email, profile, courses = [], cart = [], purchasedBooks = [], savedBookIds = [], onToggleSavedBook, onAddBookToCart, onOpenEbooks, defaultTab = "books", recommendedOnly = false }) {
  const [search, setSearch] = useState("");
  const [subjectFilter, setSubjectFilter] = useState("");
  const [levelFilter, setLevelFilter] = useState("");
  const [priceFilter, setPriceFilter] = useState("");
  const [ratingFilter, setRatingFilter] = useState("");
  const [availabilityFilter, setAvailabilityFilter] = useState("");
  const [programFilter, setProgramFilter] = useState("");
  const [minPrice, setMinPrice] = useState("");
  const [maxPrice, setMaxPrice] = useState("");
  const [qualificationFilter, setQualificationFilter] = useState("");
  const [experienceFilter, setExperienceFilter] = useState("");
  const [selected, setSelected] = useState(null);
  const [selectedTeacher, setSelectedTeacher] = useState(null);
  const [requestTeacher, setRequestTeacher] = useState(null);
  const [question, setQuestion] = useState("");
  const [hireSubject, setHireSubject] = useState("");
  const [hireSchedule, setHireSchedule] = useState("");
  const [notice, setNotice] = useState("");
  const [bookRating, setBookRating] = useState(5);
  const [bookComment, setBookComment] = useState("");
  const [books, setBooks] = useState(getPublishedBooks);
  const [bookReviews, setBookReviews] = useState(getBookReviews);
  const [courseReviews, setCourseReviews] = useState(getReviews);
  const [teacherDirectory, setTeacherDirectory] = useState([]);
  useEffect(() => {
    let cancelled = false;
    const loadDirectory = async () => {
      try {
        const response = await apiFetch("/teachers/directory");
        const result = await response.json();
        if (!response.ok || !result.success || !Array.isArray(result.teachers)) {
          throw new Error(result.message || "Teacher directory could not be loaded.");
        }
        if (!cancelled) setTeacherDirectory(result.teachers);
      } catch (error) {
        if (!cancelled) setNotice(error instanceof Error ? error.message : "Teacher directory could not be loaded.");
      }
    };
    const refresh = () => {
      setBooks(getPublishedBooks());
      setBookReviews(getBookReviews());
      setCourseReviews(getReviews());
      loadDirectory();
    };
    const events = ["storage", "educonnect:books-changed", "educonnect:book-reviews-changed", "educonnect:reviews-changed", "educonnect:teacher-profile-changed", "educonnect:teacher-courses-changed", MODERATION_VISIBILITY_EVENT];
    events.forEach((event) => window.addEventListener(event, refresh));
    loadDirectory();
    return () => { cancelled = true; events.forEach((event) => window.removeEventListener(event, refresh)); };
  }, []);
  const subjects = getStudentAcademicSubjects(profile);
  const normalizedProgram = normalizeRecommendationText(profile.program || profile.classOrProgram || "");
  const teacherMap = useMemo(() => {
    return teacherDirectory.map((user) => {
      const teacherEmail = String(user.email || "").trim().toLowerCase();
      const teachingLevel = user.teachingLevel === "college" ? "intermediate" : user.teachingLevel || "";
      const teacherProfile = {
        name: user.fullName || "",
        avatar: user.avatar || "",
        qualification: user.qualification || "",
        experience: user.experience || "",
        headline: user.headline || "",
        bio: user.aboutMe || "",
        expertise: user.expertise || "",
        availability: user.availability || "",
        teachingEducationLevel: teachingLevel,
        teachingClassNumbers: user.schoolClasses || [],
        teachingIntermediateYears: user.collegeYears || [],
        teachingStreams: user.collegeGroups || [],
        teachingDegreeLevels: user.universityDegreeLevels || [],
        teachingProgram: user.teachingProgram || "",
        teachingProgramChoices: teachingLevel === "university"
          ? user.universityPrograms || []
          : teachingLevel === "online"
            ? user.onlineCourseInterests || []
            : [],
        teachingSubjects: user.teachingSubjects || [],
      };
      const teacherCourses = courses.filter((course) => String(course.teacherEmail || "").toLowerCase() === teacherEmail);
      const teacherBooks = books.filter((book) => String(book.teacherEmail || "").toLowerCase() === teacherEmail);
      const focus = teacherFocusFor(teacherProfile);
      const publishedCourseKeys = new Set(teacherCourses.map((course) => `${teacherEmail}::${course.id}`));
      const ratings = courseReviews.filter((review) => publishedCourseKeys.has(String(review.courseKey || "").toLowerCase())).map((review) => Number(review.rating)).filter((rating) => rating >= 1 && rating <= 5);
      const ratingsFromBooks = bookReviews.filter((review) => String(review.teacherEmail || "").toLowerCase() === teacherEmail && !review.moderated).map((review) => Number(review.rating)).filter((rating) => rating >= 1 && rating <= 5);
      const bookSubjects = teacherBooks.map((book) => book.subject);
      const expertise = tokens(teacherProfile.expertise || teacherProfile.subjects || teacherProfile.specializations);
      const teachingLevels = [...new Set([...tokens(teacherProfile.teachingLevels), focus.educationLevel, ...teacherCourses.flatMap((course) => [course.educationLevel, course.targetLevel, course.classNumber ? `Class ${course.classNumber}` : "", course.intermediateYear ? `${course.intermediateYear}${Number(course.intermediateYear) === 2 ? "nd" : "st"}-Year` : ""])].filter(Boolean))];
      const programs = [...new Set([...tokens(teacherProfile.programs), focus.program, ...teacherCourses.flatMap((course) => tokens([course.program, course.programs]))].filter(Boolean))];
      return { email: teacherEmail, name: teacherProfile.name || teacherEmail.split("@")[0], profile: { ...teacherProfile, teachingLevels, programs }, courses: teacherCourses, books: teacherBooks, teachingFocus: focus.label, teachingLevels, programs, subjects: [...new Set([...expertise, ...focus.subjects, ...bookSubjects, ...teacherCourses.flatMap((course) => tokens([course.subjects, course.subject, course.specialization]))])], ratings: [...ratings, ...ratingsFromBooks], rating: average([...ratings, ...ratingsFromBooks]) };
    });
  }, [books, courses, bookReviews, courseReviews, teacherDirectory]);
  const filteredBooks = useMemo(() => {
    const query = normalizeRecommendationText(search);
    const filtered = books.filter((book) => {
      const teacherName = book.teacherName || teacherDirectory.find((teacher) => String(teacher.email).toLowerCase() === String(book.teacherEmail || "").toLowerCase())?.fullName || "";
      const haystack = normalizeRecommendationText([book.title, book.author, book.subject, book.classOrProgram, book.description, book.teacherEmail, teacherName].join(" "));
      if (query && !haystack.includes(query)) return false;
      if (subjectFilter && normalizeRecommendationText(book.subject) !== normalizeRecommendationText(subjectFilter)) return false;
      if (levelFilter && educationCategory(book.educationLevel) !== levelFilter) return false;
      if (priceFilter === "free" && !book.isFree || priceFilter === "paid" && book.isFree) return false;
      if (minPrice && Number(book.price) < Number(minPrice)) return false;
      if (maxPrice && Number(book.price) > Number(maxPrice)) return false;
      const bookRating = average(bookReviews.filter((item) => String(item.bookId) === String(book.id) && !item.moderated).map((item) => item.rating));
      if (priceFilter === "rated" && bookRating === null || ["3", "4"].includes(priceFilter) && (bookRating === null || bookRating < Number(priceFilter))) return false;
      return true;
    });
    const score = (book) => {
      const text = normalizeRecommendationText([book.title, book.subject, book.classOrProgram].join(" "));
      const classText = profile.classNumber ? normalizeRecommendationText(`class ${profile.classNumber}`) : "";
      const yearText = profile.intermediateYear ? normalizeRecommendationText(`${profile.intermediateYear === "2" ? "2nd" : "1st"} year`) : "";
      const academicProgram = normalizeRecommendationText(profile.program || profile.classOrProgram || "");
      const classMatch = classText && text.includes(classText);
      const yearMatch = yearText && (text.includes(yearText) || text.includes(`${profile.intermediateYear} year`));
      const programMatch = academicProgram && text.includes(academicProgram);
      return subjects.reduce((sum, subject) => sum + (text.includes(normalizeRecommendationText(subject)) ? 2 : 0), 0) + (normalizedProgram && text.includes(normalizedProgram) ? 3 : 0) + (programMatch ? 3 : 0) + (classMatch || yearMatch ? 4 : 0);
    };
    const profileMatches = filtered.filter((book) => score(book) > 0);
    const results = recommendedOnly ? profileMatches : filtered;
    return results.sort((a, b) => score(b) - score(a));
  }, [books, search, subjectFilter, levelFilter, priceFilter, minPrice, maxPrice, bookReviews, subjects, normalizedProgram, profile, recommendedOnly, teacherDirectory]);
  const bookSubjectOptions = [...new Set(books.map((book) => book.subject).filter(Boolean))].sort();
  const teacherSubjectOptions = [...new Set(teacherMap.flatMap((teacher) => teacher.subjects).filter(Boolean))].sort();
  const subjectOptions = [...new Set([...books.map((book) => book.subject), ...teacherMap.flatMap((teacher) => teacher.subjects)].filter(Boolean))].sort();
  const levelOptions = [{ value: "school", label: "School" }, { value: "intermediate", label: "College / Intermediate" }, { value: "university", label: "University" }, { value: "interest", label: "Interest / Online Courses" }];
  const ownedBook = (bookId) => isBookPurchased(email, bookId) || purchasedBooks.some((item) => String(item.id) === String(bookId));
  const showTeachersOnly = defaultTab === "teachers";

  function matchingTeacher(teacher) {
    const searchText = normalizeRecommendationText([teacher.teachingFocus, ...teacher.subjects, ...teacher.programs, ...teacher.courses.map((course) => course.program || ""), ...teacher.books.map((book) => book.classOrProgram || "")].join(" "));
    const profileClass = profile.classNumber ? normalizeRecommendationText(`class ${profile.classNumber}`) : "";
    const profileYear = profile.intermediateYear ? normalizeRecommendationText(`${profile.intermediateYear === "2" ? "2nd" : "1st"} year`) : "";
    return subjects.some((subject) => searchText.includes(normalizeRecommendationText(subject))) || Boolean(normalizedProgram && searchText.includes(normalizedProgram)) || Boolean(profileClass && searchText.includes(profileClass)) || Boolean(profileYear && (searchText.includes(profileYear) || searchText.includes(`${profile.intermediateYear} year`)));
  }
  const teacherResults = teacherMap.filter((teacher) => {
    const query = normalizeRecommendationText(search);
    const fullText = normalizeRecommendationText([teacher.name, teacher.email, teacher.teachingFocus, teacher.profile.qualification, teacher.profile.experience, teacher.profile.headline, teacher.profile.bio, teacher.subjects.join(" "), teacher.programs.join(" "), teacher.courses.map((item) => item.program || item.title).join(" ")].join(" "));
    return (!recommendedOnly || matchingTeacher(teacher)) && (!query || fullText.includes(query)) && (!subjectFilter || teacher.subjects.some((subject) => normalizeRecommendationText(subject) === normalizeRecommendationText(subjectFilter))) && (!levelFilter || teacher.teachingLevels.some((level) => educationCategory(level) === levelFilter)) && (!availabilityFilter || normalizeRecommendationText(teacher.profile.availability) === normalizeRecommendationText(availabilityFilter)) && (!ratingFilter || (teacher.rating !== null && teacher.rating >= (ratingFilter === "1" ? 1 : Number(ratingFilter)))) && (!qualificationFilter || normalizeRecommendationText(teacher.profile.qualification).includes(normalizeRecommendationText(qualificationFilter))) && (!experienceFilter || normalizeRecommendationText(teacher.profile.experience).includes(normalizeRecommendationText(experienceFilter))) && (!programFilter || normalizeRecommendationText([teacher.programs, ...teacher.courses.map((course) => course.program), ...teacher.books.map((book) => book.classOrProgram)].join(" ")).includes(normalizeRecommendationText(programFilter)));
  }).sort((a, b) => matchingTeacher(b) - matchingTeacher(a) || (b.rating ?? -1) - (a.rating ?? -1));

  async function openPdf(book, download = false, preview = false) {
    const hasAccess = book.isFree || ownedBook(book.id);
    if (!hasAccess && !preview) { setNotice("Purchase this eBook before opening the full PDF."); return; }
    if (download && !book.downloadAllowed) { setNotice("The teacher has not allowed PDF downloads."); return; }
    const readingTab = download ? null : window.open("about:blank", "_blank");
    if (readingTab) readingTab.opener = null;
    try {
      if (book.mongoContent && book.isFree && !preview) await enrollContent([{ ...book, itemType: "book" }]);
      const file = await loadBookFile(preview ? book.previewFileId : book.pdfFileId);
      if (!file) throw new Error("This PDF is not available in this browser.");
      const url = URL.createObjectURL(file);
      if (download) { const anchor = document.createElement("a"); anchor.href = url; anchor.download = `${book.title || "ebook"}.pdf`; anchor.click(); }
      else if (readingTab) readingTab.location.href = url;
      window.setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (error) { if (readingTab) readingTab.close(); setNotice(error.message); }
  }

  function submitReview(event) {
    event.preventDefault();
    if (!selected || !ownedBook(selected.id)) { setNotice("Only students who purchased this eBook can review it."); return; }
    saveBookReview({ id: createBookSystemId("review"), bookId: selected.id, teacherEmail: selected.teacherEmail, studentEmail: email.toLowerCase(), studentName: profile.fullName || profile.name || "Student", rating: Number(bookRating), comment: bookComment.trim(), createdAt: new Date().toISOString() });
    setBookReviews(getBookReviews()); setNotice("Your review was saved."); setBookComment("");
  }

 function submitHelp(event) {
    event.preventDefault();
    if (!requestTeacher || !question.trim()) return;
    const isHire = !["Busy", "Unavailable"].includes(requestTeacher.profile.availability);
    const subject = isHire ? `Hire request: ${requestTeacher.name}` : `Help request: ${requestTeacher.name}`;
    const description = [
      isHire ? "Student wants to hire this teacher." : "Student help request for this teacher.",
      `Teacher: ${requestTeacher.name} (${requestTeacher.email})`,
      `Teacher availability: ${requestTeacher.profile.availability || "Not specified"}`,
      hireSubject.trim() && `Subject / topic wanted: ${hireSubject.trim()}`,
      hireSchedule.trim() && `Preferred days / time slot: ${hireSchedule.trim()}`,
      `Student message: ${question.trim()}`,
    ].filter(Boolean).join("\n");
    createAdminSupportRequest({ subject, description, category: "Teacher Communication", priority: "Medium", requesterEmail: email.toLowerCase(), requesterName: profile.fullName || profile.name || "Student", requesterRole: "Student", requesterId: email.toLowerCase(), relatedRecordId: requestTeacher.email, relatedRecordTitle: requestTeacher.name, actor: email.toLowerCase() });
    setQuestion(""); setHireSubject(""); setHireSchedule(""); setRequestTeacher(null);
    setNotice(isHire ? "Hire request sent to Admin. Admin will contact you and the teacher to arrange the assignment." : "Help request sent to Admin. No teacher assignment or AI response is automatic.");
  }
  function clearFilters() { setSearch(""); setSubjectFilter(""); setLevelFilter(""); setPriceFilter(""); setRatingFilter(""); setAvailabilityFilter(""); setProgramFilter(""); setMinPrice(""); setMaxPrice(""); setQualificationFilter(""); setExperienceFilter(""); }

  return <div className="edc-books-hub edc-books-directory">
    <div className="edc-page-header-card">
      <div className="edc-page-header-content">
        <h2>Books &amp; Teachers</h2>
        <p>Search approved PDF/eBooks and real registered teacher profiles.</p>
      </div>
      <div className="edc-page-header-icon">
        <BookOpen size={40} strokeWidth={1.5} />
      </div>
    </div>



    {notice && <p className="edc-book-message" role="status">{notice}</p>}
    <section className="edc-books-stats" aria-label="Books and teacher totals">
      <article><span className="edc-books-stat-icon"><BookOpen size={20} /></span><div><small>Approved Books</small><strong>{books.length.toLocaleString()}</strong></div></article>
      <article><span className="edc-books-stat-icon"><UserRound size={20} /></span><div><small>Registered Teachers</small><strong>{teacherMap.length.toLocaleString()}</strong></div></article>
      <article><span className="edc-books-stat-icon"><Download size={20} /></span><div><small>Free Books</small><strong>{books.filter((book) => book.isFree).length.toLocaleString()}</strong></div></article>
      <article><span className="edc-books-stat-icon"><Star size={20} /></span><div><small>Teachers With Ratings</small><strong>{teacherMap.filter((teacher) => teacher.rating !== null).length.toLocaleString()}</strong></div></article>
    </section>
    <div className="edc-books-toolbar">
      <label className="edc-books-search"><span>Search this directory</span><div><Search size={16} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search books or registered teachers..." /></div></label>
      <label><span>Education level</span><select value={levelFilter} onChange={(event) => setLevelFilter(event.target.value)}><option value="">All levels</option>{levelOptions.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select></label>
      <button type="button" className="edc-book-clear" onClick={clearFilters}>Clear Filters</button>
      {!showTeachersOnly && <button type="button" className="edc-books-library-button" onClick={onOpenEbooks}>My eBooks / My Library</button>}
      <details className="edc-books-advanced-filters">
        <summary>More filters</summary>
        <div className="edc-books-advanced-grid">
          <label><span>Book price / rating</span><select value={priceFilter} onChange={(event) => setPriceFilter(event.target.value)}><option value="">All</option><option value="free">Free</option><option value="paid">Paid</option><option value="4">Rating 4+</option><option value="3">Rating 3+</option><option value="rated">Rated</option></select></label>
          <label><span>Minimum price (PKR)</span><input type="number" min="0" placeholder="Min" value={minPrice} onChange={(event) => setMinPrice(event.target.value)} /></label>
          <label><span>Maximum price (PKR)</span><input type="number" min="0" placeholder="Max" value={maxPrice} onChange={(event) => setMaxPrice(event.target.value)} /></label>
          <label><span>Teacher subject</span><select value={subjectFilter} onChange={(event) => setSubjectFilter(event.target.value)}><option value="">All subjects</option>{subjectOptions.map((item) => <option key={item}>{item}</option>)}</select></label>
          <label><span>Availability</span><select value={availabilityFilter} onChange={(event) => setAvailabilityFilter(event.target.value)}><option value="">All</option>{["Available", "Busy", "Unavailable"].map((item) => <option key={item}>{item}</option>)}</select></label>
          <label><span>Minimum teacher rating</span><select value={ratingFilter} onChange={(event) => setRatingFilter(event.target.value)}><option value="">Any</option><option value="4">4+</option><option value="3">3+</option><option value="1">Rated</option></select></label>
          <label><span>Program</span><input value={programFilter} onChange={(event) => setProgramFilter(event.target.value)} placeholder="Program name" /></label>
          <label><span>Qualification</span><input value={qualificationFilter} onChange={(event) => setQualificationFilter(event.target.value)} /></label>
          <label><span>Experience</span><input value={experienceFilter} onChange={(event) => setExperienceFilter(event.target.value)} placeholder="Experience" /></label>
        </div>
      </details>
    </div>
    <div className={`edc-books-directory-panels${showTeachersOnly ? " edc-books-teachers-only" : ""}`}>
      {!showTeachersOnly && <section className="edc-books-directory-panel">
        <div className="edc-books-panel-heading"><BookOpen size={20} /><div><h3>Browse Books</h3><span>{filteredBooks.length} matching</span></div></div>
        {bookSubjectOptions.length > 0 && <div className="edc-books-subject-chips"><button type="button" className={!subjectFilter ? "active" : ""} onClick={() => setSubjectFilter("")}>All Books</button>{bookSubjectOptions.map((subject) => <button type="button" className={subjectFilter === subject ? "active" : ""} key={subject} onClick={() => setSubjectFilter(subject)}>{subject}</button>)}</div>}
        {filteredBooks.length ? <div className="edc-books-grid edc-books-directory-grid">{filteredBooks.map((book) => <BookCard key={book.id} book={book} reviews={bookReviews.filter((item) => String(item.bookId) === String(book.id) && !item.moderated)} purchased={ownedBook(book.id)} inCart={cart.some((item) => item.itemType === "book" && String(item.id) === String(book.id))} saved={savedBookIds.some((id) => String(id) === String(book.id))} onToggleSave={() => onToggleSavedBook?.(book.id)} reporterEmail={email} reporterName={profile.fullName || profile.name || "Student"} onDetails={() => { setSelected(book); setBookRating(5); setBookComment(""); }} onRead={() => openPdf(book)} onDownload={() => openPdf(book, true)} onCart={() => onAddBookToCart(book)} />)}</div> : <p className="edc-books-empty">No approved books match your filters.</p>}
      </section>}
      <section className="edc-books-directory-panel">
        <div className="edc-books-panel-heading"><UserRound size={20} /><div><h3>Discover Teachers</h3><span>{teacherResults.length} matching</span></div></div>
        {!showTeachersOnly && teacherSubjectOptions.length > 0 && <div className="edc-books-subject-chips"><button type="button" className={!subjectFilter ? "active" : ""} onClick={() => setSubjectFilter("")}>All Teachers</button>{teacherSubjectOptions.map((subject) => <button type="button" className={subjectFilter === subject ? "active" : ""} key={subject} onClick={() => setSubjectFilter(subject)}>{subject}</button>)}</div>}
        <p className="edc-books-directory-caption">Profiles and ratings come from registered teachers and saved student reviews.</p>
        {teacherResults.length ? <div className="edc-books-grid edc-books-directory-grid">{teacherResults.map((teacher) => <article className="edc-teacher-public-card" key={teacher.email}>
  <div className="edc-tpc-head">
    {teacher.profile.avatar ? <img src={teacher.profile.avatar} alt="" /> : <span><UserRound size={20} /></span>}
    <div className="edc-tpc-id">
      <h4>{teacher.name}</h4>
      <p>{teacher.profile.headline || teacher.profile.qualification || "Registered teacher"}</p>
    </div>
    {teacher.profile.availability ? <span className={`edc-tpc-avail edc-tpc-avail-${String(teacher.profile.availability).toLowerCase()}`}><i />{teacher.profile.availability}</span> : null}
  </div>
  <p className="edc-tpc-subjects-line">{teacher.subjects.length ? teacher.subjects.join(" · ") : "Subjects not provided"}</p>
  <div className="edc-tpc-facts">
    <span><BookOpen size={13} /><strong>{teacher.courses.length}</strong><small>{teacher.courses.length === 1 ? "Course" : "Courses"}</small></span>
    <i />
    <span><Download size={13} /><strong>{teacher.books.length}</strong><small>{teacher.books.length === 1 ? "PDF" : "PDFs"}</small></span>
    <i />
    <span className="edc-tpc-fact-rating">{teacher.rating === null ? <><Star size={13} /><small>Not Yet Rated</small></> : <><Star size={13} fill="currentColor" /><strong>{teacher.rating.toFixed(1)}</strong><small>({teacher.ratings.length})</small></>}</span>
  </div>
  <div className="edc-tpc-actions">
    <button type="button" className="edc-book-clear" onClick={() => setSelectedTeacher(teacher)}>View Profile</button>
    <button type="button" onClick={() => { setRequestTeacher(teacher); setQuestion(""); setHireSubject(""); setHireSchedule(""); }}>{["Busy", "Unavailable"].includes(teacher.profile.availability) ? "Contact Admin" : "Request to Hire"}</button>
  </div>
</article>)}</div> : <p className="edc-books-empty">No registered teachers match your filters.</p>}
      </section>
    </div>
    {selected && <div className="edc-pds-modal-backdrop" onClick={() => setSelected(null)}><section className="edc-pds-modal" role="dialog" aria-modal="true" aria-label={`${selected.title} details`} onClick={(event) => event.stopPropagation()}><button type="button" className="edc-pds-close" onClick={() => setSelected(null)} aria-label="Close"><X size={18} /></button><h2>{selected.title}</h2><p>By {selected.author || selected.teacherName} · {selected.subject}</p><p>{selected.educationLevel}{selected.classOrProgram ? ` · ${selected.classOrProgram}` : ""}</p><p>{selected.description}</p><ReportAction reporterEmail={email} reporterName={profile.fullName || profile.name || "Student"} target={{ reportType: "content", targetType: "pdf", targetId: String(selected.id), targetTitle: selected.title, targetOwnerEmail: selected.teacherEmail, targetOwnerName: selected.teacherName, targetRole: "Teacher" }} />{bookReviews.filter((item) => String(item.bookId) === String(selected.id)).map((review) => <article className="edc-book-public-review" key={review.id}><strong>{review.studentName || review.studentEmail}</strong><span> &middot; {review.rating}/5</span>{review.comment && <p>{review.comment}</p>}<ReportAction reporterEmail={email} reporterName={profile.fullName || profile.name || "Student"} target={{ reportType: "content", targetType: "book-review", targetId: String(review.id), targetTitle: `Review of ${selected.title}`, targetOwnerEmail: review.teacherEmail || selected.teacherEmail, targetRole: "Teacher" }} /></article>)}<p>{selected.isFree ? "Free PDF" : `PKR ${Number(selected.price).toLocaleString()}`} · Rating: {average(bookReviews.filter((item) => String(item.bookId) === String(selected.id) && !item.moderated).map((item) => item.rating))?.toFixed(1) || "Not Yet Rated"}</p><p>Full PDF access requires purchase; a teacher-provided preview is available when shown.</p>{(selected.isFree || ownedBook(selected.id)) ? <><button type="button" onClick={() => openPdf(selected)}><ExternalLink size={15} /> Read Online</button>{selected.downloadAllowed && <button type="button" onClick={() => openPdf(selected, true)}><Download size={15} /> Download PDF</button>}</> : <button type="button" onClick={() => { onAddBookToCart(selected); setSelected(null); }}>Add to Cart</button>}
      {selected.previewFileId && !ownedBook(selected.id) && <button type="button" className="edc-book-clear" onClick={() => openPdf(selected, false, true)}>Read Preview</button>}
      {ownedBook(selected.id) && <form className="edc-book-review-form" onSubmit={submitReview}><h3>Rate this eBook</h3><label>Rating<select value={bookRating} onChange={(event) => setBookRating(Number(event.target.value))}>{[5,4,3,2,1].map((value) => <option key={value} value={value}>{value} stars</option>)}</select></label><textarea value={bookComment} onChange={(event) => setBookComment(event.target.value)} maxLength={1000} placeholder="Write a review (optional)" /><button type="submit"><Star size={15} /> Save Review</button></form>}</section></div>}
    {selectedTeacher && <div className="edc-pds-modal-backdrop" onClick={() => setSelectedTeacher(null)}><section className="edc-pds-modal edc-teacher-profile-modal" role="dialog" aria-modal="true" aria-label={`${selectedTeacher.name} profile`} onClick={(event) => event.stopPropagation()}><button type="button" className="edc-pds-close" onClick={() => setSelectedTeacher(null)} aria-label="Close"><X size={18} /></button><header className="edc-tpf-header"><div className="edc-tpf-avatar">{selectedTeacher.profile.avatar ? <img src={selectedTeacher.profile.avatar} alt="" /> : <span><UserRound size={32} /></span>}</div><div className="edc-tpf-name-block"><h2>{selectedTeacher.name}</h2><p className="edc-tpf-headline">{selectedTeacher.profile.headline || "Registered Teacher"}</p><p className="edc-tpf-rating">{selectedTeacher.rating === null ? <><Star size={14} /> Not Yet Rated</> : <><Star size={14} fill="currentColor" /> {selectedTeacher.rating.toFixed(1)} · {selectedTeacher.ratings.length} reviews</>}</p></div></header>{selectedTeacher.profile.bio && <section className="edc-tpf-section"><h3>About</h3><p>{selectedTeacher.profile.bio}</p></section>}<section className="edc-tpf-section"><h3>Teacher Information</h3><div className="edc-tpf-info-grid"><div className="edc-tpf-info-item"><span className="edc-tpf-info-label">Qualification</span><span className="edc-tpf-info-value">{selectedTeacher.profile.qualification || "Not provided"}</span></div><div className="edc-tpf-info-item"><span className="edc-tpf-info-label">Experience</span><span className="edc-tpf-info-value">{selectedTeacher.profile.experience || "Not provided"}</span></div><div className="edc-tpf-info-item"><span className="edc-tpf-info-label">Teaching Levels</span><span className="edc-tpf-info-value">{tokens(selectedTeacher.profile.teachingLevels).join(", ") || "Not provided"}</span></div><div className="edc-tpf-info-item"><span className="edc-tpf-info-label">Availability</span><span className="edc-tpf-info-value">{selectedTeacher.profile.availability || "Not specified"}</span></div><div className="edc-tpf-info-item"><span className="edc-tpf-info-label">Teaching Focus</span><span className="edc-tpf-info-value">{selectedTeacher.teachingFocus || "Not specified"}</span></div><div className="edc-tpf-info-item"><span className="edc-tpf-info-label">Subjects / Specialization</span><span className="edc-tpf-info-value">{selectedTeacher.subjects.join(", ") || "Not provided"}</span></div></div></section><section className="edc-tpf-section"><div className="edc-tpf-chips-row"><div className="edc-tpf-chip-group"><span className="edc-tpf-chip-label">Subjects</span><div className="edc-tpf-chips">{selectedTeacher.subjects.length ? selectedTeacher.subjects.map((subject) => <span key={subject} className="edc-tpf-chip">{subject}</span>) : <span className="edc-tpf-chip edc-tpf-chip-empty">Not provided</span>}</div></div><div className="edc-tpf-chip-group"><span className="edc-tpf-chip-label">Programs</span><div className="edc-tpf-chips">{tokens(selectedTeacher.profile.programs).length ? tokens(selectedTeacher.profile.programs).map((program) => <span key={program} className="edc-tpf-chip">{program}</span>) : <span className="edc-tpf-chip edc-tpf-chip-empty">Not provided</span>}</div></div></div></section><section className="edc-tpf-stats" aria-label="Teacher totals"><article><BookOpen size={18} /><div><small>Published Courses</small><strong>{selectedTeacher.courses.length}</strong></div></article><article><BookOpen size={18} /><div><small>Published eBooks</small><strong>{selectedTeacher.books.length}</strong></div></article><article><Star size={18} /><div><small>Total Reviews</small><strong>{selectedTeacher.ratings.length}</strong></div></article><article><Star size={18} /><div><small>Average Rating</small><strong>{selectedTeacher.rating === null ? "—" : selectedTeacher.rating.toFixed(1)}</strong></div></article></section><section className="edc-tpf-section"><h3>Published Courses ({selectedTeacher.courses.length})</h3>{selectedTeacher.courses.length ? <ul className="edc-tpf-list">{selectedTeacher.courses.map((course) => <li className="edc-tpf-course-card" key={course.id}><div className="edc-tpf-item-head"><BookOpen size={16} /><h4>{course.title}</h4></div><p className="edc-tpf-item-meta">{[course.program || course.category, course.level || course.educationLevel || course.targetLevel].filter(Boolean).join(" · ") || "General"}</p>{course.description && <p className="edc-tpf-item-desc">{course.description}</p>}<ReportAction reporterEmail={email} reporterName={profile.fullName || profile.name || "Student"} target={{ reportType: "content", targetType: "course", targetId: `${selectedTeacher.email}::${course.id}`, targetTitle: course.title, targetOwnerEmail: selectedTeacher.email, targetOwnerName: selectedTeacher.name, targetRole: "Teacher" }} /></li>)}</ul> : <p className="edc-tpf-empty">No published courses yet.</p>}</section><section className="edc-tpf-section"><h3>Published PDF / eBooks ({selectedTeacher.books.length})</h3>{selectedTeacher.books.length ? <ul className="edc-tpf-list">{selectedTeacher.books.map((book) => <li className="edc-tpf-book-card" key={book.id}><div className="edc-tpf-item-head"><BookOpen size={16} /><h4>{book.title}</h4></div><p className="edc-tpf-item-meta">{[book.subject, book.educationLevel, book.classOrProgram].filter(Boolean).join(" · ") || "General"}</p><p className="edc-tpf-item-meta">{book.isFree ? "Free PDF" : `PKR ${Number(book.price || 0).toLocaleString()}`}{book.author ? ` · by ${book.author}` : ""}{book.pages > 0 ? ` · ${book.pages} pages` : ""}</p>{book.description && <p className="edc-tpf-item-desc">{book.description}</p>}<ReportAction reporterEmail={email} reporterName={profile.fullName || profile.name || "Student"} target={{ reportType: "content", targetType: "pdf", targetId: String(book.id), targetTitle: book.title, targetOwnerEmail: selectedTeacher.email, targetOwnerName: selectedTeacher.name, targetRole: "Teacher" }} /></li>)}</ul> : <p className="edc-tpf-empty">No published PDF/eBooks yet.</p>}</section><section className="edc-tpf-report"><ReportAction label="Report teacher" reporterEmail={email} reporterName={profile.fullName || profile.name || "Student"} target={{ reportType: "user", targetType: "teacher", targetId: selectedTeacher.email, targetTitle: selectedTeacher.name, targetRole: "Teacher", targetOwnerEmail: selectedTeacher.email, targetOwnerName: selectedTeacher.name }} /></section></section></div>}
    {requestTeacher && <div className="edc-pds-modal-backdrop" onClick={() => setRequestTeacher(null)}><form className="edc-pds-modal" onSubmit={submitHelp} onClick={(event) => event.stopPropagation()}><button type="button" className="edc-pds-close" onClick={() => setRequestTeacher(null)} aria-label="Close"><X size={18} /></button><h2>{["Busy", "Unavailable"].includes(requestTeacher.profile.availability) ? "Contact Admin" : "Request to Hire Teacher"}</h2><p>{requestTeacher.name}{requestTeacher.profile.headline ? ` · ${requestTeacher.profile.headline}` : ""}<br />Availability: {requestTeacher.profile.availability || "Not specified"} · Subjects: {requestTeacher.subjects.join(", ") || "Not provided"}</p><label>Subject / topic you want tutored<input type="text" required maxLength={120} value={hireSubject} onChange={(event) => setHireSubject(event.target.value)} placeholder="e.g. Mathematics for Class 10" /></label><label>Preferred days / time slot<input type="text" required maxLength={150} value={hireSchedule} onChange={(event) => setHireSchedule(event.target.value)} placeholder="e.g. Mon, Wed, Fri — 4pm to 6pm" /></label><label>Your message to Admin<textarea required maxLength={1500} rows={5} value={question} onChange={(event) => setQuestion(event.target.value)} placeholder="Tell the Admin what you need, your city, online or in-person, budget if any, etc." /></label><button type="submit"><Send size={15} /> {["Busy", "Unavailable"].includes(requestTeacher.profile.availability) ? "Send Help Request" : "Send Hire Request"}</button></form></div>}
  </div>;
}

function BookCard({ book, reviews, purchased, inCart, saved, onToggleSave, reporterEmail, reporterName, onDetails, onRead, onDownload, onCart }) {
  const [coverUrl, setCoverUrl] = useState("");
  const rating = average(reviews.map((item) => item.rating));
  useEffect(() => { let active = true; let objectUrl = ""; if (book.coverFileId) loadBookFile(book.coverFileId).then((file) => { if (active && file) { objectUrl = URL.createObjectURL(file); setCoverUrl(objectUrl); } }).catch(() => {}); return () => { active = false; if (objectUrl) URL.revokeObjectURL(objectUrl); }; }, [book.coverFileId]);
  return <article className="edc-public-book-card">{coverUrl ? <img className="edc-public-book-cover" src={coverUrl} alt="" /> : <div className="edc-public-book-cover edc-public-book-cover-empty"><BookOpen size={32} /></div>}<div className="edc-public-book-body"><span className="edc-book-status">{book.isFree ? "Free" : "Paid"}</span><h4>{book.title}</h4><p>{book.author || book.teacherName} · {book.subject}</p><p>{book.educationLevel}{book.classOrProgram ? ` · ${book.classOrProgram}` : ""}</p>{book.pages > 0 && <p>{book.pages} pages</p>}<p>{book.description || ""}</p><p className="edc-books-rating">{rating === null ? "Not Yet Rated" : <><Star size={14} fill="currentColor" /> {rating.toFixed(1)} · {reviews.length} reviews</>}</p><strong>{book.isFree ? "Free" : `PKR ${Number(book.price).toLocaleString()}`}</strong><div className="edc-book-actions"><button type="button" className="edc-book-clear" onClick={onDetails}>View Details</button><button type="button" className="edc-book-clear edc-book-save" onClick={onToggleSave} aria-pressed={saved} aria-label={`${saved ? "Remove" : "Save"} ${book.title} ${saved ? "from" : "to"} wishlist`} title={saved ? "Remove from wishlist" : "Save to wishlist"}><Heart size={14} fill={saved ? "currentColor" : "none"} />{saved ? "Saved" : "Save"}</button>{book.isFree || purchased ? <button type="button" onClick={onRead}>Read Online</button> : <button type="button" disabled={inCart} onClick={onCart}>{inCart ? "In Cart" : "Add to Cart"}</button>}{(book.isFree || purchased) && book.downloadAllowed && <button type="button" className="edc-book-clear" onClick={onDownload}>Download PDF <Download size={14} /></button>}<ReportAction reporterEmail={reporterEmail} reporterName={reporterName} target={{ reportType: "content", targetType: "pdf", targetId: String(book.id), targetTitle: book.title, targetOwnerEmail: book.teacherEmail, targetOwnerName: book.teacherName, targetRole: "Teacher" }} /></div></div></article>;
}
