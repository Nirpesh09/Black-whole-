// data.js — Tutor marketplace data layer. Single source of truth for all tutors.
window.TUTOR_DATA = (function () {
  var TUTORS = [
    {
      id: 1,
      name: "Ananya Iyer",
      subject: "Mathematics",
      subjects: ["Mathematics"],
      rating: 4.9,
      reviewCount: 132,
      rate: 600,
      level: "Class 6–12, Competitions",
      experience: "9 years",
      location: "Bengaluru, Karnataka",
      intro: "IIT-graduate turned full-time maths mentor. I make algebra, calculus and problem-solving feel approachable and build exam confidence.",
      verified: true,
      reviews: [
        { name: "Rohan S.", rating: 5, text: "Ananya ma'am rebuilt my son's confidence in maths. He went from failing to an 88 in boards." },
        { name: "Divya K.", rating: 5, text: "Incredibly patient and structured. Detailed notes for every class. Highly recommend." },
        { name: "Mehul P.", rating: 4, text: "Great teacher, slightly strict on homework — which honestly helped." }
      ],
      slots: ["Mon 6:00 PM", "Tue 7:30 PM", "Thu 5:00 PM", "Sat 11:00 AM"]
    },
    {
      id: 2,
      name: "Arjun Mehta",
      subject: "Physics",
      subjects: ["Physics"],
      rating: 4.8,
      reviewCount: 98,
      rate: 550,
      level: "Class 11–12, JEE / NEET",
      experience: "7 years",
      location: "Mumbai, Maharashtra",
      intro: "Physics should feel like a story, not a formula sheet. I teach concepts first, then the problems — so they stick.",
      verified: true,
      reviews: [
        { name: "Ishita R.", rating: 5, text: "Arjun sir explains derivations so clearly. Physics went from my weakest to strongest subject." },
        { name: "Kabir D.", rating: 5, text: "Fantastic for JEE prep. He knows exactly what the exam expects." }
      ],
      slots: ["Mon 8:00 PM", "Wed 6:30 PM", "Fri 7:00 PM", "Sun 10:00 AM"]
    },
    {
      id: 3,
      name: "Priya Sharma",
      subject: "Chemistry",
      subjects: ["Chemistry"],
      rating: 4.7,
      reviewCount: 76,
      rate: 500,
      level: "Class 9–12, NEET",
      experience: "6 years",
      location: "Delhi",
      intro: "Organic chemistry doesn't have to be memorisation. I turn reactions into patterns you can reason about.",
      verified: true,
      reviews: [
        { name: "Aarav N.", rating: 5, text: "Priya ma'am makes organic chemistry click. Her reaction maps are gold." },
        { name: "Sanya T.", rating: 4, text: "Very clear notes and quick doubt resolution on chat." }
      ],
      slots: ["Tue 5:00 PM", "Thu 7:00 PM", "Sat 4:00 PM"]
    },
    {
      id: 4,
      name: "Rahul Deshpande",
      subject: "English",
      subjects: ["English"],
      rating: 4.6,
      reviewCount: 64,
      rate: 450,
      level: "Class 6–12, Communication",
      experience: "5 years",
      location: "Pune, Maharashtra",
      intro: "Literature, grammar and essay writing - taught with a love of language so students actually enjoy reading and writing.",
      verified: false,
      reviews: [
        { name: "Neha B.", rating: 5, text: "My daughter's writing improved so much in two months. Excellent feedback on essays." },
        { name: "Karan V.", rating: 4, text: "Good pace, engaging lessons. Recommend for board English." }
      ],
      slots: ["Mon 5:30 PM", "Wed 4:00 PM", "Fri 6:00 PM"]
    },
    {
      id: 5,
      name: "Sneha Reddy",
      subject: "Mathematics",
      subjects: ["Mathematics"],
      rating: 4.9,
      reviewCount: 154,
      rate: 650,
      level: "Class 8–12, JEE",
      experience: "8 years",
      location: "Hyderabad, Telangana",
      intro: "Former JEE Advanced scorer. I focus on problem-solving speed and accuracy with a personal study plan.",
      verified: true,
      reviews: [
        { name: "Aditya G.", rating: 5, text: "Sneha ma'am's test series are the reason I scored 95 in maths." },
        { name: "Pooja M.", rating: 5, text: "She identifies weak areas within one session. Very efficient." }
      ],
      slots: ["Tue 6:00 PM", "Thu 8:00 PM", "Sun 9:00 AM"]
    },
    {
      id: 6,
      name: "Vikram Nair",
      subject: "Physics",
      subjects: ["Physics"],
      rating: 4.5,
      reviewCount: 58,
      rate: 480,
      level: "Class 9–12",
      experience: "6 years",
      location: "Kochi, Kerala",
      intro: "CBSE and State board Physics made visual. I use demonstrations and real-world examples in every class.",
      verified: false,
      reviews: [
        { name: "Alisha F.", rating: 5, text: "Sir explains electricity and optics wonderfully. Concepts finally make sense." }
      ],
      slots: ["Mon 7:00 PM", "Wed 5:30 PM", "Sat 3:00 PM"]
    },
    {
      id: 7,
      name: "Fatima Khan",
      subject: "Chemistry",
      subjects: ["Chemistry"],
      rating: 4.8,
      reviewCount: 87,
      rate: 580,
      level: "Class 11–12, JEE / NEET",
      experience: "9 years",
      location: "Lucknow, Uttar Pradesh",
      intro: "Physical and inorganic chemistry with a focus on numericals and NCERT depth for entrance exams.",
      verified: true,
      reviews: [
        { name: "Zoya A.", rating: 5, text: "Her numerical practice sets are superb for NEET. Cleared my doubts instantly." },
        { name: "Rehan M.", rating: 5, text: "Very dedicated. Sends extra practice material every week." }
      ],
      slots: ["Wed 7:00 PM", "Fri 8:30 PM", "Sun 11:00 AM"]
    },
    {
      id: 8,
      name: "Kavya Subramaniam",
      subject: "English",
      subjects: ["English"],
      rating: 4.7,
      reviewCount: 71,
      rate: 520,
      level: "Class 6–12, IELTS / Spoken",
      experience: "7 years",
      location: "Chennai, Tamil Nadu",
      intro: "From grammar foundations to fluent spoken English and IELTS prep. Supportive, feedback-rich sessions.",
      verified: true,
      reviews: [
        { name: "Tarun J.", rating: 5, text: "Helped me go from nervous to confident in speaking. IELTS jumped from 6 to 7.5." },
        { name: "Meera S.", rating: 4, text: "Great pronunciation coaching and friendly atmosphere." }
      ],
      slots: ["Tue 7:00 PM", "Thu 6:00 PM", "Sat 10:00 AM"]
    },
    {
      id: 9,
      name: "Dev Patel",
      subject: "Mathematics",
      subjects: ["Mathematics"],
      rating: 4.4,
      reviewCount: 43,
      rate: 420,
      level: "Class 6–10",
      experience: "4 years",
      location: "Ahmedabad, Gujarat",
      intro: "Friendly, patient maths tutoring for middle school. I break topics into small wins so kids stay motivated.",
      verified: false,
      reviews: [
        { name: "Manan C.", rating: 5, text: "My brother actually looks forward to maths class now. Great with kids." }
      ],
      slots: ["Mon 4:00 PM", "Wed 6:00 PM", "Sat 5:00 PM"]
    },
    {
      id: 10,
      name: "Ritu Jha",
      subject: "Physics",
      subjects: ["Physics"],
      rating: 4.6,
      reviewCount: 52,
      rate: 500,
      level: "Class 8–12",
      experience: "5 years",
      location: "Patna, Bihar",
      intro: "Concept-first Physics with lots of practice problems for both board exams and competitive prep.",
      verified: false,
      reviews: [
        { name: "Nikhil K.", rating: 5, text: "Very methodical. Her shortcuts for numericals are a lifesaver." }
      ],
      slots: ["Tue 4:30 PM", "Thu 5:30 PM", "Sun 4:00 PM"]
    },
    {
      id: 11,
      name: "Aditi Rao",
      subject: "English",
      subjects: ["English"],
      rating: 4.8,
      reviewCount: 66,
      rate: 540,
      level: "Class 9–12, Writing",
      experience: "6 years",
      location: "Indore, Madhya Pradesh",
      intro: "Creative writing, comprehension and grammar, with an editorial eye for improving every student's prose.",
      verified: true,
      reviews: [
        { name: "Gauri P.", rating: 5, text: "Aditi ma'am edited my essays with such care. My board score jumped." },
        { name: "Harsh W.", rating: 4, text: "Helpful, detailed feedback every single week." }
      ],
      slots: ["Mon 6:30 PM", "Fri 5:00 PM", "Sun 12:00 PM"]
    },
    {
      id: 12,
      name: "Mohit Kulkarni",
      subject: "Chemistry",
      subjects: ["Chemistry"],
      rating: 4.5,
      reviewCount: 49,
      rate: 470,
      level: "Class 9–12",
      experience: "5 years",
      location: "Nagpur, Maharashtra",
      intro: "Chemistry that connects lab to life - organic reactions, mole concepts and practical exam prep.",
      verified: false,
      reviews: [
        { name: "Sakshi D.", rating: 5, text: "Explains tricky mole concept problems really clearly." }
      ],
      slots: ["Mon 5:00 PM", "Wed 8:00 PM", "Sat 2:00 PM"]
    }
  ];

  var SUBJECTS = ["Mathematics", "Physics", "Chemistry", "English"];

  function getById(id) {
    var n = parseInt(id, 10);
    for (var i = 0; i < TUTORS.length; i++) {
      if (TUTORS[i].id === n) return TUTORS[i];
    }
    return null;
  }

  return {
    tutors: TUTORS,
    subjects: SUBJECTS,
    getById: getById
  };
})();
