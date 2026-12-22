package model

type Canvas struct {
	ID        string `json:"id"`
	Name      string `json:"name"`
	CreatedAt string `json:"createdAt"`
	UpdatedAt string `json:"updatedAt"`
}

type CanvasInput struct {
	Name string `json:"name"`
}

type Person struct {
	ID               string   `json:"id"`
	CanvasID         string   `json:"canvasId"`
	Name             string   `json:"name"`
	AvatarURL        *string  `json:"avatarUrl"`
	Gender           string   `json:"gender"`
	GenealogyName    *string  `json:"genealogyName"`
	CourtesyName     *string  `json:"courtesyName"`
	Aliases          *string  `json:"aliases"`
	BirthDate        *string  `json:"birthDate"`
	BirthCalendar    string   `json:"birthCalendar"`
	BirthLeapMonth   bool     `json:"birthLeapMonth"`
	BirthDateApprox  bool     `json:"birthDateApprox"`
	BirthTime        *string  `json:"birthTime"`
	DeathDate        *string  `json:"deathDate"`
	DeathCalendar    string   `json:"deathCalendar"`
	DeathLeapMonth   bool     `json:"deathLeapMonth"`
	DeathDateApprox  bool     `json:"deathDateApprox"`
	DeathTime        *string  `json:"deathTime"`
	IsDeceased       bool     `json:"isDeceased"`
	Address          *string  `json:"address"`
	AddressLat       *float64 `json:"addressLat"`
	AddressLng       *float64 `json:"addressLng"`
	NativePlace      *string  `json:"nativePlace"`
	BirthPlace       *string  `json:"birthPlace"`
	DeathPlace       *string  `json:"deathPlace"`
	BurialPlace      *string  `json:"burialPlace"`
	RankInFamily     *string  `json:"rankInFamily"`
	GenerationName   *string  `json:"generationName"`
	Branch           *string  `json:"branch"`
	GenerationNumber *int     `json:"generationNumber"`
	Occupation       *string  `json:"occupation"`
	Education        *string  `json:"education"`
	Title            *string  `json:"title"`
	Achievements     *string  `json:"achievements"`
	Bio              *string  `json:"bio"`
	Notes            *string  `json:"notes"`
	Phone            *string  `json:"phone"`
	Wechat           *string  `json:"wechat"`
	Email            *string  `json:"email"`
	Tags             []string `json:"tags"`
	X                float64  `json:"x"`
	Y                float64  `json:"y"`
	CreatedAt        string   `json:"createdAt"`
	UpdatedAt        string   `json:"updatedAt"`
}

type Relationship struct {
	ID           string  `json:"id"`
	CanvasID     string  `json:"canvasId"`
	Type         string  `json:"type"`
	FromPersonID string  `json:"fromPersonId"`
	ToPersonID   string  `json:"toPersonId"`
	IsDivorced   bool    `json:"isDivorced"`
	MarriageDate *string `json:"marriageDate"`
	DivorceDate  *string `json:"divorceDate"`
	ParentType   *string `json:"parentType"`
	ParentRole   *string `json:"parentRole"`
	ChildOrder   *int    `json:"childOrder"`
	SpouseOrder  *int    `json:"spouseOrder"`
	CreatedAt    string  `json:"createdAt"`
	UpdatedAt    string  `json:"updatedAt"`
}

type PersonInput struct {
	Name             string   `json:"name"`
	AvatarURL        string   `json:"avatarUrl"`
	Gender           string   `json:"gender"`
	GenealogyName    string   `json:"genealogyName"`
	CourtesyName     string   `json:"courtesyName"`
	Aliases          string   `json:"aliases"`
	BirthDate        string   `json:"birthDate"`
	BirthCalendar    string   `json:"birthCalendar"`
	BirthLeapMonth   bool     `json:"birthLeapMonth"`
	BirthDateApprox  bool     `json:"birthDateApprox"`
	BirthTime        string   `json:"birthTime"`
	DeathDate        string   `json:"deathDate"`
	DeathCalendar    string   `json:"deathCalendar"`
	DeathLeapMonth   bool     `json:"deathLeapMonth"`
	DeathDateApprox  bool     `json:"deathDateApprox"`
	DeathTime        string   `json:"deathTime"`
	IsDeceased       bool     `json:"isDeceased"`
	Address          string   `json:"address"`
	AddressLat       *float64 `json:"addressLat"`
	AddressLng       *float64 `json:"addressLng"`
	NativePlace      string   `json:"nativePlace"`
	BirthPlace       string   `json:"birthPlace"`
	DeathPlace       string   `json:"deathPlace"`
	BurialPlace      string   `json:"burialPlace"`
	RankInFamily     string   `json:"rankInFamily"`
	GenerationName   string   `json:"generationName"`
	Branch           string   `json:"branch"`
	GenerationNumber *int     `json:"generationNumber"`
	Occupation       string   `json:"occupation"`
	Education        string   `json:"education"`
	Title            string   `json:"title"`
	Achievements     string   `json:"achievements"`
	Bio              string   `json:"bio"`
	Notes            string   `json:"notes"`
	Phone            string   `json:"phone"`
	Wechat           string   `json:"wechat"`
	Email            string   `json:"email"`
	Tags             []string `json:"tags"`
	X                float64  `json:"x"`
	Y                float64  `json:"y"`
}

type PositionInput struct {
	X *float64 `json:"x"`
	Y *float64 `json:"y"`
}

type RelationshipInput struct {
	Type         string `json:"type"`
	FromPersonID string `json:"fromPersonId"`
	ToPersonID   string `json:"toPersonId"`
	IsDivorced   bool   `json:"isDivorced"`
	MarriageDate string `json:"marriageDate"`
	DivorceDate  string `json:"divorceDate"`
	ParentType   string `json:"parentType"`
	ParentRole   string `json:"parentRole"`
	ChildOrder   *int   `json:"childOrder"`
	SpouseOrder  *int   `json:"spouseOrder"`
}

type RelationshipUpdateInput struct {
	IsDivorced   bool   `json:"isDivorced"`
	MarriageDate string `json:"marriageDate"`
	DivorceDate  string `json:"divorceDate"`
	ParentType   string `json:"parentType"`
	ParentRole   string `json:"parentRole"`
	ChildOrder   *int   `json:"childOrder"`
	SpouseOrder  *int   `json:"spouseOrder"`
}

type PersonEvent struct {
	ID          string  `json:"id"`
	CanvasID    string  `json:"canvasId"`
	PersonID    string  `json:"personId"`
	Type        string  `json:"type"`
	Title       string  `json:"title"`
	EventDate   *string `json:"eventDate"`
	Location    *string `json:"location"`
	Description *string `json:"description"`
	CreatedAt   string  `json:"createdAt"`
	UpdatedAt   string  `json:"updatedAt"`
}

type PersonEventInput struct {
	Type        string `json:"type"`
	Title       string `json:"title"`
	EventDate   string `json:"eventDate"`
	Location    string `json:"location"`
	Description string `json:"description"`
}

type PersonSource struct {
	ID          string  `json:"id"`
	CanvasID    string  `json:"canvasId"`
	PersonID    string  `json:"personId"`
	SourceType  string  `json:"sourceType"`
	Title       string  `json:"title"`
	Provider    *string `json:"provider"`
	Reliability string  `json:"reliability"`
	Description *string `json:"description"`
	CreatedAt   string  `json:"createdAt"`
	UpdatedAt   string  `json:"updatedAt"`
}

type PersonSourceInput struct {
	SourceType  string `json:"sourceType"`
	Title       string `json:"title"`
	Provider    string `json:"provider"`
	Reliability string `json:"reliability"`
	Description string `json:"description"`
}

type PersonMedia struct {
	ID        string  `json:"id"`
	CanvasID  string  `json:"canvasId"`
	PersonID  string  `json:"personId"`
	MediaType string  `json:"mediaType"`
	Title     *string `json:"title"`
	URL       string  `json:"url"`
	FileName  *string `json:"fileName"`
	MimeType  *string `json:"mimeType"`
	SizeBytes int64   `json:"sizeBytes"`
	CreatedAt string  `json:"createdAt"`
	UpdatedAt string  `json:"updatedAt"`
}

type PersonMediaInput struct {
	MediaType string `json:"mediaType"`
	Title     string `json:"title"`
	URL       string `json:"url"`
	FileName  string `json:"fileName"`
	MimeType  string `json:"mimeType"`
	SizeBytes int64  `json:"sizeBytes"`
}

type Graph struct {
	Persons       []Person       `json:"persons"`
	Relationships []Relationship `json:"relationships"`
	Events        []PersonEvent  `json:"events"`
	Sources       []PersonSource `json:"sources"`
	Media         []PersonMedia  `json:"media"`
}

const (
	ExportFormat  = "xtree-export"
	ExportVersion = 1
)

type CanvasExport struct {
	Name          string         `json:"name"`
	Persons       []Person       `json:"persons"`
	Relationships []Relationship `json:"relationships"`
	Events        []PersonEvent  `json:"events"`
	Sources       []PersonSource `json:"sources"`
	Media         []PersonMedia  `json:"media"`
}

type ExportDocument struct {
	Format     string         `json:"format"`
	Version    int            `json:"version"`
	ExportedAt string         `json:"exportedAt"`
	Canvases   []CanvasExport `json:"canvases"`
}

type ImportResult struct {
	Canvases             []Canvas `json:"canvases"`
	PersonCount          int      `json:"personCount"`
	RelationshipCount    int      `json:"relationshipCount"`
	EventCount           int      `json:"eventCount"`
	SourceCount          int      `json:"sourceCount"`
	MediaCount           int      `json:"mediaCount"`
	ResourceCount        int      `json:"resourceCount"`
	MissingResourceCount int      `json:"missingResourceCount"`
}
