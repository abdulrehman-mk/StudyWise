"""
StudyWise Curated Catalog for Degree Programs, Courses, and Topics.
Simple, easily expandable catalog for academic planning without external dependencies.
"""

# Common Degree Programs
COMMON_PROGRAMS = [
    "BS Computer Science",
    "BS Software Engineering",
    "BS Artificial Intelligence",
    "BS Information Technology",
    "BS Data Science",
    "BS Cyber Security",
    "BBA",
    "Accounting and Finance",
    "Psychology",
    "Economics",
    "Mathematics",
    "Electrical Engineering",
    "Other / Enter Manually"
]

# Program-to-Courses Curated Suggestions
PROGRAM_COURSES = {
    "BS Computer Science": [
        {"name": "Data Structures & Algorithms", "code": "CS201"},
        {"name": "Object-Oriented Programming", "code": "CS102"},
        {"name": "Database Systems", "code": "CS301"},
        {"name": "Operating Systems", "code": "CS304"},
        {"name": "Computer Networks", "code": "CS302"},
        {"name": "Design & Analysis of Algorithms", "code": "CS305"},
        {"name": "Artificial Intelligence", "code": "CS401"},
        {"name": "Theory of Automata & Formal Languages", "code": "CS303"},
        {"name": "Software Engineering Principles", "code": "SE101"},
        {"name": "Web Application Development", "code": "CS205"}
    ],
    "BS Software Engineering": [
        {"name": "Software Engineering Principles", "code": "SE101"},
        {"name": "Software Architecture & Design", "code": "SE301"},
        {"name": "Software Requirements Engineering", "code": "SE201"},
        {"name": "Software Testing & Quality Assurance", "code": "SE302"},
        {"name": "Web Technologies", "code": "SE202"},
        {"name": "Database Systems", "code": "CS301"},
        {"name": "Data Structures & Algorithms", "code": "CS201"},
        {"name": "Agile Software Development", "code": "SE401"},
        {"name": "Software Project Management", "code": "SE402"}
    ],
    "BS Artificial Intelligence": [
        {"name": "Introduction to AI", "code": "AI101"},
        {"name": "Machine Learning", "code": "AI201"},
        {"name": "Deep Learning & Neural Networks", "code": "AI301"},
        {"name": "Natural Language Processing", "code": "AI302"},
        {"name": "Computer Vision", "code": "AI303"},
        {"name": "Knowledge-Based Systems", "code": "AI401"},
        {"name": "Probability & Statistics for AI", "code": "MTH205"},
        {"name": "Data Structures & Algorithms", "code": "CS201"}
    ],
    "BS Information Technology": [
        {"name": "Network Administration", "code": "IT201"},
        {"name": "Information Security Fundamentals", "code": "IT202"},
        {"name": "Cloud Computing Infrastructure", "code": "IT301"},
        {"name": "IT Project Management", "code": "IT302"},
        {"name": "Database Administration", "code": "IT303"},
        {"name": "Web Systems & Technologies", "code": "IT204"},
        {"name": "System Integration & Architecture", "code": "IT401"}
    ],
    "BS Data Science": [
        {"name": "Data Science Fundamentals", "code": "DS101"},
        {"name": "Statistical Inference & Modeling", "code": "DS201"},
        {"name": "Data Mining & Warehousing", "code": "DS301"},
        {"name": "Big Data Technologies", "code": "DS302"},
        {"name": "Data Visualization & Communication", "code": "DS202"},
        {"name": "Machine Learning", "code": "AI201"},
        {"name": "Linear Algebra for Data Science", "code": "MTH102"}
    ],
    "BS Cyber Security": [
        {"name": "Introduction to Cybersecurity", "code": "CY101"},
        {"name": "Network Security & Cryptography", "code": "CY201"},
        {"name": "Ethical Hacking & Penetration Testing", "code": "CY301"},
        {"name": "Digital Forensics & Incident Response", "code": "CY302"},
        {"name": "Cyber Threat Intelligence", "code": "CY401"},
        {"name": "Secure Software Development", "code": "CY303"}
    ],
    "BBA": [
        {"name": "Principles of Management", "code": "MGT101"},
        {"name": "Marketing Management", "code": "MKT201"},
        {"name": "Organizational Behavior", "code": "MGT202"},
        {"name": "Business Strategy & Policy", "code": "MGT401"},
        {"name": "Human Resource Management", "code": "HRM301"},
        {"name": "Business Communication", "code": "ENG102"},
        {"name": "Business Ethics & Law", "code": "LAW201"}
    ],
    "Accounting and Finance": [
        {"name": "Financial Accounting", "code": "ACC101"},
        {"name": "Managerial Accounting", "code": "ACC201"},
        {"name": "Corporate Finance", "code": "FIN201"},
        {"name": "Financial Statement Analysis", "code": "FIN301"},
        {"name": "Auditing & Assurance", "code": "ACC302"},
        {"name": "Investment Analysis & Portfolio Management", "code": "FIN401"},
        {"name": "Taxation Laws & Practices", "code": "ACC401"}
    ],
    "Psychology": [
        {"name": "Introduction to Psychology", "code": "PSY101"},
        {"name": "Cognitive Psychology", "code": "PSY201"},
        {"name": "Social Psychology", "code": "PSY202"},
        {"name": "Developmental Psychology", "code": "PSY301"},
        {"name": "Research Methods in Psychology", "code": "PSY302"},
        {"name": "Abnormal & Clinical Psychology", "code": "PSY401"},
        {"name": "Biopsychology", "code": "PSY203"}
    ],
    "Economics": [
        {"name": "Principles of Microeconomics", "code": "ECO101"},
        {"name": "Principles of Macroeconomics", "code": "ECO102"},
        {"name": "Intermediate Microeconomics", "code": "ECO201"},
        {"name": "Intermediate Macroeconomics", "code": "ECO202"},
        {"name": "Econometrics", "code": "ECO301"},
        {"name": "International Trade & Finance", "code": "ECO302"},
        {"name": "Public Finance & Policy", "code": "ECO401"}
    ],
    "Mathematics": [
        {"name": "Calculus I & Analytical Geometry", "code": "MTH101"},
        {"name": "Linear Algebra", "code": "MTH102"},
        {"name": "Calculus II & Multivariable", "code": "MTH201"},
        {"name": "Differential Equations", "code": "MTH202"},
        {"name": "Discrete Mathematics", "code": "MTH203"},
        {"name": "Probability & Statistics", "code": "MTH301"},
        {"name": "Numerical Analysis", "code": "MTH302"}
    ],
    "Electrical Engineering": [
        {"name": "Electric Circuit Analysis", "code": "EE101"},
        {"name": "Digital Logic Design", "code": "EE201"},
        {"name": "Signals and Systems", "code": "EE301"},
        {"name": "Electromagnetic Field Theory", "code": "EE302"},
        {"name": "Control Systems Engineering", "code": "EE401"},
        {"name": "Power Systems Engineering", "code": "EE402"}
    ]
}

# Course-to-Topics Curated Suggestions (keyed by normalized identifiers)
COURSE_TOPICS = {
    "data structures": [
        "Arrays, Stacks & Queues",
        "Singly & Doubly Linked Lists",
        "Binary Search Trees & AVL Trees",
        "Graph Representations & Traversals (BFS/DFS)",
        "Hash Tables & Collision Resolution",
        "Heap & Priority Queues",
        "Sorting Algorithms (Merge, Quick, Heap)",
        "Dynamic Programming Basics"
    ],
    "object-oriented programming": [
        "Classes, Objects & Constructors",
        "Inheritance & Method Overriding",
        "Polymorphism & Abstract Classes",
        "Encapsulation & Access Modifiers",
        "Interfaces & Multiple Inheritance",
        "Exception Handling & Custom Exceptions",
        "File I/O & Serialization"
    ],
    "database systems": [
        "Entity-Relationship (ER) Modeling",
        "Relational Algebra & Normalization (1NF, 2NF, 3NF, BCNF)",
        "SQL DDL, DML & Joins",
        "Indexing & Query Execution Plans",
        "Transactions, ACID Properties & Concurrency",
        "Database Triggers & Stored Procedures",
        "NoSQL Architecture & Document Stores"
    ],
    "operating systems": [
        "Process Lifecycle & Context Switching",
        "CPU Scheduling Algorithms (FCFS, SJF, Round Robin)",
        "Inter-Process Communication (IPC)",
        "Deadlocks: Detection, Prevention & Avoidance",
        "Memory Management & Paging",
        "Virtual Memory & Page Replacement (FIFO, LRU)",
        "File System Implementation & Disk Scheduling"
    ],
    "computer networks": [
        "OSI 7-Layer vs TCP/IP Protocol Stack",
        "IP Addressing, Subnetting & CIDR",
        "Routing Protocols (OSPF, BGP, RIP)",
        "Transport Protocols: TCP Flow Control vs UDP",
        "Application Layer Protocols (HTTP, DNS, DHCP)",
        "Network Security: Firewalls, TLS/SSL & VPNs"
    ],
    "artificial intelligence": [
        "Search Algorithms (A*, Breadth-First, Depth-First)",
        "Constraint Satisfaction Problems",
        "Game Playing & Minimax with Alpha-Beta Pruning",
        "Knowledge Representation & First-Order Logic",
        "Probabilistic Reasoning & Bayesian Networks",
        "Introduction to Reinforcement Learning"
    ],
    "machine learning": [
        "Supervised vs Unsupervised Learning Overview",
        "Linear & Logistic Regression",
        "Decision Trees & Ensemble Methods (Random Forest)",
        "Model Evaluation Metrics (Precision, Recall, ROC-AUC)",
        "Clustering: K-Means & Hierarchical",
        "Overfitting, Regularization (L1/L2) & Cross-Validation"
    ],
    "software engineering": [
        "Software Development Life Cycle (SDLC) Models",
        "Agile Methodology & Scrum Framework",
        "Requirements Elicitation & Use Case Specifications",
        "UML Class, Sequence & State Diagrams",
        "Software Design Patterns (Singleton, Factory, Observer)",
        "Unit Testing, Integration Testing & Code Coverage"
    ],
    "financial accounting": [
        "Accounting Equation & Dual Aspect Concept",
        "Journal Entries, Ledgers & Trial Balance",
        "Preparation of Income Statement & Balance Sheet",
        "Cash Flow Statement: Operating, Investing, Financing",
        "Depreciation Methods (Straight-Line & Declining Balance)",
        "Inventory Valuation (FIFO, LIFO, Weighted Average)"
    ],
    "principles of management": [
        "Four Functions of Management (POLC)",
        "Organizational Structure & Departmentation",
        "Strategic Planning & SWOT Analysis",
        "Leadership Theories (Trait, Behavioral, Contingency)",
        "Workplace Motivation (Maslow, Herzberg)",
        "Organizational Culture & Change Management"
    ],
    "calculus": [
        "Limits, Continuity & Squeeze Theorem",
        "Derivatives: Power, Product, Quotient & Chain Rules",
        "Applications of Derivatives (Optimization & Curve Sketching)",
        "Fundamental Theorem of Calculus",
        "Techniques of Integration (Substitution, Integration by Parts)",
        "Infinite Sequences & Series Convergence Tests"
    ],
    "microeconomics": [
        "Law of Demand, Supply & Market Equilibrium",
        "Price, Income & Cross Elasticity",
        "Consumer Theory: Indifference Curves & Budget Constraints",
        "Production Costs (Fixed, Variable, Marginal Costs)",
        "Perfect Competition vs Monopoly Markets",
        "Market Failures & Externalities"
    ],
    "psychology": [
        "Biological Bases of Behavior & Brain Structures",
        "Classical Conditioning & Operant Conditioning",
        "Memory Systems: Sensory, Working & Long-Term",
        "Cognitive Development (Piaget's Stages)",
        "Personality Theories (Freud, Trait Theory, Humanistic)",
        "Psychological Disorders & Diagnostic Criteria (DSM-5)"
    ]
}

def get_suggested_courses_for_program(program_name):
    """
    Returns curated course suggestions matching the student's degree program.
    If the program is not in the curated dictionary, returns an empty list.
    """
    if not program_name:
        return []

    # Clean and match against keys
    clean_name = program_name.strip()
    for prog_key, courses in PROGRAM_COURSES.items():
        if clean_name.lower() == prog_key.lower():
            return courses

    # Fallback to substring matching if user has slight variation
    for prog_key, courses in PROGRAM_COURSES.items():
        if prog_key.lower() in clean_name.lower() or clean_name.lower() in prog_key.lower():
            return courses

    return []

def get_suggested_topics_for_course(course_name):
    """
    Returns curated topic suggestions matching the course title.
    Uses keyword and substring matching against the catalog.
    """
    if not course_name:
        return []

    clean_course = course_name.strip().lower()

    # Exact or substring match against catalog keys
    for key, topics in COURSE_TOPICS.items():
        if key in clean_course or clean_course in key:
            return topics

    # Word-level keyword match for common phrases
    keywords_map = {
        "algorithm": "data structures",
        "structure": "data structures",
        "object": "object-oriented programming",
        "oop": "object-oriented programming",
        "database": "database systems",
        "sql": "database systems",
        "operating": "operating systems",
        "network": "computer networks",
        "intelligence": "artificial intelligence",
        "learning": "machine learning",
        "software": "software engineering",
        "accounting": "financial accounting",
        "finance": "financial accounting",
        "management": "principles of management",
        "calculus": "calculus",
        "derivative": "calculus",
        "microeconomic": "microeconomics",
        "macroeconomic": "microeconomics",
        "psychology": "psychology"
    }

    for word, target_key in keywords_map.items():
        if word in clean_course:
            return COURSE_TOPICS.get(target_key, [])

    return []

