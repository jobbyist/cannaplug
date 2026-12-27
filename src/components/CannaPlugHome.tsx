import { saleStep, batchNote } from "@/lib/sale-step";
import { BLACK_FRIDAY_NOTICE_ENDS, BLACK_FRIDAY_PATH, homeEventsAndPromotions } from "@/lib/events";
import { ResponsibleConsumptionDialog } from "@/components/ResponsibleConsumptionDialog";
import { submitContactFn, subscribeNewsletterFn } from "@/lib/forms.functions";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion, useScroll } from "framer-motion";
import {
  ArrowRight,
  BadgeCheck,
  CalendarDays,
  Gift,
  Images,
  Bug,
  Check,
  ChevronDown,
  ChevronRight,
  CircleUserRound,
  BriefcaseBusiness,
  Clock3,
  Headphones,
  Instagram,
  Leaf,
  Mail,
  MapPin,
  Menu,
  MessageCircle,
  Newspaper,
  PackageCheck,
  Phone,
  Play,
  Search,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Store,
  TicketPercent,
  Truck,
  UsersRound,
  X,
} from "lucide-react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ThemeToggle } from "@/components/ThemeToggle";
import { journalListQuery, formatJournalDate } from "@/lib/journal";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { SheetTrigger } from "@/components/ui/sheet";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { CartDrawer } from "@/components/CartDrawer";
import { ReportBugDialog } from "@/components/ReportBugDialog";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { GetTheAppStory } from "@/components/pwa/GetTheAppStory";
import { PWA_ENABLED } from "@/lib/pwa/flag";
import { rand, useCart } from "@/lib/cart";
import { getHomeCatalogueFn } from "@/lib/admin.functions";
import { useAuth } from "@/hooks/useAuth";
import { useStaffLink } from "@/hooks/useStaffLink";
import heroImage from "@/assets/cannaplug-hero.jpg";
import categoryImage from "@/assets/cannaplug-categories.jpg";
import productImage from "@/assets/cannaplug-products.jpg";
import editorialImage from "@/assets/cannaplug-editorial.jpg";
import storeAsset from "@/assets/cannaplug-storefront.jpg.asset.json";
import logoImage from "@/assets/cannaplug-logo.png";
import logoImageWhite from "@/assets/cannaplug-logo-white.png";

const storeVideoWebm = "/videos/cannaplug-store.webm";
const storeVideoMp4 = "/videos/cannaplug-store.mp4";
const storeVideoPoster = "/videos/cannaplug-store-poster.jpg";

const stories = [
  {
    label: "My Story",
    title: "CannaPlug",
    copy: "Good plants. Great people.",
    icon: Leaf,
    image: heroImage,
    cta: "Discover our story",
  },
  {
    label: "Menu",
    title: "Explore the CannaPlug Menu.",
    copy: "A considered selection for every kind of experience.",
    icon: Menu,
    image: categoryImage,
    cta: "View the menu",
  },
  {
    label: "Products",
    title: "Curated cannabis. Premium quality.",
    copy: "Products selected with care, knowledge and high standards.",
    icon: ShoppingBag,
    image: productImage,
    cta: "Shop products",
  },
  {
    label: "Deals",
    title: "Plug into something special.",
    copy: "Limited drops and thoughtful rewards for our community.",
    icon: TicketPercent,
    image: productImage,
    cta: "See the latest",
  },
  {
    label: "Events",
    title: "Good vibes. Great people.",
    copy: "Meet the people shaping cannabis culture in South Africa.",
    icon: CalendarDays,
    image: editorialImage,
    cta: "See events & promotions",
  },
  {
    label: "Newsroom",
    title: "Cannabis culture, decoded.",
    copy: "Useful, informed stories without the noise.",
    icon: Newspaper,
    image: editorialImage,
    cta: "Read the journal",
  },
  {
    label: "Locations",
    title: "Come visit the Plug.",
    copy: "Shop 002, One On Mutual, Pretoria Central.",
    icon: MapPin,
    image: storeAsset.url,
    cta: "Get directions",
  },
  {
    label: "Contact",
    title: "Come say hello.",
    copy: "Real advice from knowledgeable people who care.",
    icon: Mail,
    image: storeAsset.url,
    cta: "Contact us",
  },
];

const news = [
  [
    "Cannabis education",
    "Understanding Cannabis Strains: Indica vs Sativa vs Hybrid",
    "The language is familiar. The science is more nuanced. Here’s a clear place to begin.",
    "08 Sep 2026",
    "editorial-pos-1",
  ],
  [
    "Industry",
    "The Rise of Premium Cannabis in South Africa",
    "A closer look at the people, craft and standards shaping a more considered market.",
    "02 Sep 2026",
    "editorial-pos-2",
  ],
  [
    "Wellness",
    "Cannabis & Wellness: A More Informed Conversation",
    "Thoughtful guidance for making responsible, personal and well-informed choices.",
    "28 Aug 2026",
    "editorial-pos-3",
  ],
];

export function Logo({ inverse = false }: { inverse?: boolean }) {
  return (
    <a href="/#top" aria-label="CannaPlug home" className={inverse ? "logo inverse" : "logo"}>
      <img src={inverse ? logoImageWhite : logoImage} alt="CannaPlug" />
    </a>
  );
}

function SectionHeading({
  eyebrow,
  title,
  action,
  href = "/#shop",
}: {
  eyebrow?: string;
  title: string;
  action?: string;
  href?: string;
}) {
  return (
    <div className="section-heading">
      <div>
        {eyebrow && <p className="eyebrow">{eyebrow}</p>}
        <h2>{title}</h2>
      </div>
      {action && (
        <a href={href} className="text-link">
          {action}
          <ArrowRight size={15} />
        </a>
      )}
    </div>
  );
}

function Reveal({ children, className = "" }: { children: ReactNode; className?: string }) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      className={className}
      initial={reduce ? false : { opacity: 0, y: 26 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-80px" }}
      transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.div>
  );
}

function StoryNavigation() {
  const [active, setActive] = useState<number | null>(null);
  const story = active === null ? null : stories[active];
  useEffect(() => {
    if (!story) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const closeOnEscape = (event: KeyboardEvent) => event.key === "Escape" && setActive(null);
    window.addEventListener("keydown", closeOnEscape);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", closeOnEscape);
    };
  }, [story]);
  return (
    <>
      <div className="stories-wrap" aria-label="CannaPlug stories">
        <div className="stories">
          {PWA_ENABLED && <GetTheAppStory />}
          {stories.map((item, i) => (
            <button key={item.label} className="story" onClick={() => setActive(i)}>
              <span className="story-ring">
                <item.icon size={22} />
              </span>
              <span>{item.label}</span>
            </button>
          ))}
          <a className="story-social" href={INSTAGRAM_URL} target="_blank" rel="noreferrer">
            Join our community <Instagram size={16} />
          </a>
        </div>
      </div>
      <AnimatePresence>
        {story && (
          <motion.div
            className="story-modal"
            role="dialog"
            aria-modal="true"
            aria-label={story.title}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setActive(null)}
          >
            <motion.article
              initial={{ opacity: 0, scale: 0.97, y: 16 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.98, y: 8 }}
              transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="story-progress">
                <span />
              </div>
              <IconButton
                aria-label="Close story"
                className="story-close"
                onClick={() => setActive(null)}
              >
                <X size={20} />
              </IconButton>
              <img src={story.image} alt="" />
              <div className="story-shade" />
              <div className="story-copy">
                <p>{story.label}</p>
                <h2>{story.title}</h2>
                <span>{story.copy}</span>
                <Button onClick={() => setActive(null)}>
                  {story.cta}
                  <ArrowRight size={15} />
                </Button>
              </div>
            </motion.article>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

type NavIconEntry = readonly [typeof Store, string, string, string?];

function MobileNav({
  open,
  onClose,
  user,
  primaryLinks,
  exploreLinks,
  onReportBug,
}: {
  open: boolean;
  onClose: () => void;
  user: unknown;
  primaryLinks: readonly NavIconEntry[];
  exploreLinks: readonly NavIconEntry[];
  /** Opens the "Report a bug" popup (the menu closes first). */
  onReportBug: () => void;
}) {
  const staff = useStaffLink();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const closeOnEscape = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    window.addEventListener("keydown", closeOnEscape);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", closeOnEscape);
    };
  }, [open, onClose]);
  if (!mounted) return null;
  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          className="mobile-nav-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.aside
            className="mobile-nav"
            role="dialog"
            aria-modal="true"
            aria-label="Main menu"
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mobile-nav-head">
              <Logo />
              <IconButton aria-label="Close menu" onClick={onClose}>
                <X size={22} />
              </IconButton>
            </div>
            <div className="mobile-nav-body">
              <nav className="mobile-nav-primary">
                {primaryLinks.map(([Icon, label, href], index) => (
                  <a
                    className={index === 0 ? "active" : ""}
                    key={href}
                    href={href}
                    onClick={onClose}
                  >
                    <Icon size={20} />
                    <span>{label}</span>
                    {index === 1 && <small>Curated</small>}
                  </a>
                ))}
              </nav>
              <div className="mobile-explore">
                <div className="mobile-explore-title">
                  <span>
                    <Leaf size={20} />
                    Explore
                  </span>
                  <ChevronDown size={18} />
                </div>
                <div className="mobile-explore-grid">
                  {exploreLinks.map(([Icon, label, href, badge]) => (
                    <a key={href} href={href} onClick={onClose}>
                      {badge && <em className="nav-badge">{badge}</em>}
                      <Icon size={25} />
                      <span>{label}</span>
                    </a>
                  ))}
                  <button
                    type="button"
                    data-testid="report-bug-tile"
                    onClick={() => {
                      onClose();
                      onReportBug();
                    }}
                  >
                    <Bug size={25} />
                    <span>Report a bug</span>
                  </button>
                </div>
              </div>
              <nav className="mobile-nav-secondary">
                {staff && (
                  <a href="/admin" onClick={onClose}>
                    <BriefcaseBusiness size={19} />
                    <span>Admin</span>
                    <ChevronRight size={17} />
                  </a>
                )}
                <a href="/#contact" onClick={onClose}>
                  <MessageCircle size={19} />
                  <span>Contact the team</span>
                  <ChevronRight size={17} />
                </a>
                <a href="/account" onClick={onClose}>
                  <CircleUserRound size={19} />
                  <span>{user ? "Your account" : "Sign in / Join"}</span>
                  <ChevronRight size={17} />
                </a>
              </nav>
            </div>
            <div className="mobile-nav-foot">
              <span>18+ · Consume responsibly</span>
              <a href={INSTAGRAM_URL} target="_blank" rel="noreferrer">
                Instagram <Instagram size={15} />
              </a>
            </div>
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

/** Black Friday + Cyber Monday notice above the header; goes away by itself after Monday 30 Nov (SAST). */
function PromoNotice() {
  const [show, setShow] = useState(false);
  // Decided after mount (not in the initial state) so server and browser markup match.
  useEffect(() => {
    const remaining = BLACK_FRIDAY_NOTICE_ENDS - Date.now();
    if (remaining <= 0) return;
    setShow(true);
    // Hide it when the deadline passes, even if the page stays open.
    const id = window.setTimeout(() => setShow(false), Math.min(remaining, 2 ** 31 - 1));
    return () => window.clearTimeout(id);
  }, []);
  if (!show) return null;
  return (
    <a className="promo-notice" href={BLACK_FRIDAY_PATH} data-testid="promo-notice">
      <b>Black Friday + Cyber Monday</b>
      <span>27 – 30 Nov · in-store deals, online-only prices and double points</span>
      <u>See the deals</u>
    </a>
  );
}

export function Header() {
  const { scrollY } = useScroll();
  const [compact, setCompact] = useState(false);
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState(false);
  const [term, setTerm] = useState("");
  const [bugOpen, setBugOpen] = useState(false);
  const navigate = useNavigate();
  const { count } = useCart();
  const { user } = useAuth();
  const staff = useStaffLink();
  useEffect(() => scrollY.on("change", (value) => setCompact(value > 80)), [scrollY]);
  const links: [string, string][] = [
    ["Home", "/"],
    ["Catalog", "/shop"],
    ["Specials", "/shop?sale=true"],
    ["Events & Promotions", "/events"],
    ["Journal", "/journal"],
    ["About", "/about"],
    ["Contact", "/#contact"],
  ];
  const primaryLinks = [
    [Store, "Home", "/"],
    [ShoppingBag, "Catalog", "/shop"],
    [Menu, "Specials", "/shop?sale=true"],
    [CalendarDays, "Events", "/events"],
  ] as const;
  const exploreLinks = [
    [Leaf, "Our story", "/about"],
    [Gift, "Rewards", "/rewards", "New"],
    [Images, "Gallery", "/gallery"],
    [Newspaper, "Newsroom", "/journal"],
    [TicketPercent, "Promotions", "/events"],
    [MapPin, "Visit Pretoria", "/#contact"],
  ] as const satisfies readonly NavIconEntry[];
  return (
    <>
      <PromoNotice />
      <header className={compact ? "header compact" : "header"}>
        <div className="header-inner">
          <Logo />
          <nav>
            {links.map(([label, href]) => (
              <a key={href} href={href}>
                {label}
              </a>
            ))}
          </nav>
          <div className="header-actions">
            <IconButton
              aria-label="Search"
              aria-expanded={search}
              onClick={() => setSearch(!search)}
            >
              <Search size={20} />
            </IconButton>
            <a
              className="header-icon-link desktop-icon"
              aria-label={user ? "Your account" : "Sign in"}
              href="/account"
            >
              <CircleUserRound size={20} />
            </a>
            {staff && (
              <a
                className="header-icon-link desktop-icon"
                aria-label="Open admin"
                title="Admin"
                href="/admin"
              >
                <BriefcaseBusiness size={20} />
              </a>
            )}
            <ThemeToggle />
            <CartDrawer
              trigger={
                <SheetTrigger asChild>
                  <button
                    className="cart-pill"
                    aria-label={`Shopping bag, ${count} item${count === 1 ? "" : "s"}`}
                  >
                    <ShoppingBag size={18} />
                    <span className="cart-pill-label">Cart</span>
                    <b key={count} className={count > 0 ? "cart-count has-items" : "cart-count"}>
                      {count}
                    </b>
                  </button>
                </SheetTrigger>
              }
            />
            <IconButton
              aria-label="Open menu"
              aria-expanded={open}
              className="mobile-menu"
              onClick={() => setOpen(true)}
            >
              <Menu size={21} />
            </IconButton>
          </div>
        </div>
        {search && (
          <motion.div className="search-panel" initial={{ height: 0 }} animate={{ height: "auto" }}>
            <form
              role="search"
              className="flex w-full items-center gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                const q = term.trim().slice(0, 80);
                setSearch(false);
                void navigate({ to: "/shop", search: q ? { q } : {} });
              }}
            >
              <Search size={18} />
              <input
                autoFocus
                aria-label="Search products"
                placeholder="Search the menu: name, category, strain…"
                value={term}
                onChange={(e) => setTerm(e.target.value)}
              />
            </form>
          </motion.div>
        )}
      </header>
      <Breadcrumbs />
      <MobileNav
        open={open}
        onClose={() => setOpen(false)}
        user={user}
        primaryLinks={primaryLinks}
        exploreLinks={exploreLinks}
        onReportBug={() => setBugOpen(true)}
      />
      <ReportBugDialog open={bugOpen} onOpenChange={setBugOpen} />
    </>
  );
}

function Hero() {
  return (
    <section className="hero" id="top">
      <img
        className="hero-image"
        src={heroImage}
        alt="Premium CannaPlug cannabis flower and apothecary jar"
        width={1920}
        height={1080}
      />
      <div className="hero-wash" />
      <motion.div
        className="hero-content"
        initial={{ opacity: 0, y: 30 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.8 }}
      >
        <p className="eyebrow">Premium cannabis dispensary</p>
        <h1>
          QUALITY CANNABIS.
          <br />
          <em>REAL PEOPLE.</em>
        </h1>
        <p className="hero-lede">
          Premium products. Expert guidance.
          <br />A better cannabis experience.
        </p>
        <div className="hero-buttons">
          <Button
            onClick={() => document.querySelector("#shop")?.scrollIntoView({ behavior: "smooth" })}
          >
            Shop now <ArrowRight size={16} />
          </Button>
          <Button
            variant="outline"
            onClick={() =>
              document.querySelector("#categories")?.scrollIntoView({ behavior: "smooth" })
            }
          >
            Explore the menu <ArrowRight size={16} />
          </Button>
        </div>
      </motion.div>
      <div className="trust-row">
        {[
          [Leaf, "Premium quality"],
          [BadgeCheck, "Lab tested"],
          [Truck, "Free in-store pickup"],
          [Headphones, "Expert support"],
        ].map(([I, label]) => {
          const C = I as typeof Leaf;
          return (
            <div key={label as string}>
              <C size={22} />
              <span>{label as string}</span>
            </div>
          );
        })}
      </div>
    </section>
  );
}

type HomeCatalogue = Awaited<ReturnType<typeof getHomeCatalogueFn>>;

/** Live catalogue for the homepage (featured products + categories), fetched once on the client. */
function useHomeCatalogue() {
  const [data, setData] = useState<HomeCatalogue | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    getHomeCatalogueFn()
      .then((d) => live && setData(d))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, []);
  return { data, failed };
}

const POS_CLASSES = ["pos-1", "pos-2", "pos-3", "pos-4", "pos-5"];

function Categories({ catalogue }: { catalogue: HomeCatalogue | null }) {
  const cats = catalogue?.categories ?? [];
  return (
    <section className="page-section" id="categories">
      <Reveal>
        <SectionHeading title="SHOP BY CATEGORY" action="View all" />
        <div className="category-grid">
          {cats.length === 0 && (
            <p className="text-sm text-muted-foreground" aria-live="polite">
              Loading the menu…
            </p>
          )}
          {cats.map(({ name, tagline }, i) => (
            <a
              href={`/shop?category=${encodeURIComponent(name)}`}
              className="category-card"
              key={name}
            >
              <div className="category-image">
                <img
                  src={categoryImage}
                  alt={`${name} category`}
                  className={`category-${POS_CLASSES[i % POS_CLASSES.length]}`}
                  loading="lazy"
                  width={1920}
                  height={768}
                />
              </div>
              <div>
                <h3>{name}</h3>
                <p>{tagline}</p>
              </div>
              <span>
                <ArrowRight size={16} />
              </span>
            </a>
          ))}
        </div>
      </Reveal>
    </section>
  );
}

function Products({ catalogue, failed }: { catalogue: HomeCatalogue | null; failed: boolean }) {
  const [added, setAdded] = useState<string | null>(null);
  const { add } = useCart();
  const items = catalogue?.featured ?? [];
  return (
    <section className="page-section product-section" id="shop">
      <Reveal>
        <SectionHeading eyebrow="Curated selection" title="FEATURED PRODUCTS" action="Shop all" />
        <div className="product-grid">
          {items.length === 0 && (
            <p className="text-sm text-muted-foreground" aria-live="polite">
              {failed
                ? "The menu is unavailable right now. Please try again shortly."
                : "Loading featured products…"}
            </p>
          )}
          {items.map((p, i) => (
            <article className="product-card" key={p.id}>
              <div className="product-visual">
                {(p.badge || p.regular_price_rand != null) && (
                  <span className="badge">{p.regular_price_rand != null ? "Sale" : p.badge}</span>
                )}
                <img
                  src={p.image_url ?? (p.category === "Accessories" ? categoryImage : productImage)}
                  alt={p.name}
                  className={
                    p.image_url ? undefined : `product-${POS_CLASSES[i % POS_CLASSES.length]}`
                  }
                  loading="lazy"
                  width={1920}
                  height={768}
                />
              </div>
              <div className="product-info">
                <p>{p.subcategory ?? p.category}</p>
                <h3>
                  <a href={`/shop?category=${encodeURIComponent(p.category)}`}>{p.name}</a>
                </h3>
                <div>
                  <b>
                    {p.regular_price_rand != null && (
                      <s className="mr-1 text-xs font-normal opacity-60">
                        {rand(p.regular_price_rand)}
                      </s>
                    )}
                    {rand(p.price_rand)}
                    {p.sold_by_weight ? " / g" : ""}
                    {batchNote(p) && (
                      <span className="block text-[0.65rem] font-semibold text-primary">
                        {batchNote(p)}
                      </span>
                    )}
                  </b>
                  <Button
                    aria-label={`Add ${p.name} to cart`}
                    onClick={() => {
                      add({
                        productId: p.id,
                        name: p.name,
                        price: p.price_rand,
                        unit: p.unit,
                        step: saleStep(p),
                      });
                      setAdded(p.id);
                      window.setTimeout(() => setAdded(null), 1600);
                    }}
                  >
                    {added === p.id ? (
                      <>
                        <Check size={15} /> Added
                      </>
                    ) : (
                      <>
                        Add to cart <ShoppingBag size={15} />
                      </>
                    )}
                  </Button>
                </div>
              </div>
            </article>
          ))}
        </div>
      </Reveal>
    </section>
  );
}

function CampaignBanner() {
  return (
    <section className="campaign-shell" id="plug-back">
      <Reveal>
        <div className="campaign">
          <div className="campaign-title">
            <p className="eyebrow">Pre-roll tube take-back · Now on</p>
            <h2>
              PLUG
              <br />
              BACK.
            </h2>
            <p>Recycle & get rewarded.</p>
          </div>
          <div className="campaign-copy">
            <div className="bring-get">
              <b>BRING</b>
              <span>
                10 empty <strong>CannaPlug</strong>
                <br />
                pre-roll tubes
              </span>
              <b>GET</b>
              <span>
                1 complimentary
                <br />
                <strong>Greenhouse</strong> pre-roll
              </span>
            </div>
            <h3>
              10 TUBES <i>=</i> 1 FREE
            </h3>
            <blockquote>
              Less plastic on the streets.
              <br />
              More smoke in your pocket.
            </blockquote>
            <small>In-store only · Original CannaPlug tubes · While stocks last</small>
          </div>
        </div>
      </Reveal>
    </section>
  );
}

function ExperienceSection() {
  const points = [
    [MessageCircle, "Expert guidance", "Real advice. No judgement."],
    [ShieldCheck, "Quality assured", "A carefully selected range."],
    [UsersRound, "Community", "Culture, education and connection."],
    [PackageCheck, "Discretion", "Professional at every touchpoint."],
  ];
  return (
    <section className="experience" id="experience">
      <Reveal className="experience-inner">
        <div className="experience-copy">
          <p className="eyebrow">Good plants. Great people.</p>
          <h2>
            THE CANNA PLUG
            <br />
            <em>EXPERIENCE</em>
          </h2>
          <p>We're more than a dispensary — we're a community.</p>
          <p>
            CannaPlug is built on quality, education and a deep respect for the plant. Whether
            you're exploring cannabis for the first time or you're already a connoisseur, we're here
            to elevate the experience.
          </p>
        </div>
        <div className="principles">
          {points.map(([I, title, copy]) => {
            const C = I as typeof Leaf;
            return (
              <div key={title as string}>
                <C size={27} />
                <h3>{title as string}</h3>
                <p>{copy as string}</p>
              </div>
            );
          })}
        </div>
      </Reveal>
    </section>
  );
}

function Newsroom() {
  const { data: latest } = useQuery(journalListQuery(4));
  return (
    <section className="page-section" id="newsroom">
      <Reveal>
        <div className="section-heading">
          <div>
            <p className="eyebrow">The CannaPlug Journal</p>
            <h2>NEWSROOM</h2>
          </div>
          <Link to="/journal" className="text-link">
            All stories <ArrowRight size={15} />
          </Link>
        </div>
        <div className="news-grid">
          {(latest?.length ? latest : []).map((a, i) => (
            <article className={i === 0 ? "news-card news-lead" : "news-card"} key={a.id}>
              <div className="news-image">
                {a.cover_image_url ? (
                  <img
                    src={a.cover_image_url}
                    alt={a.cover_alt ?? a.title}
                    className="news-photo"
                    loading="lazy"
                    decoding="async"
                  />
                ) : (
                  <img src={editorialImage} alt={a.title} loading="lazy" />
                )}
              </div>
              <div className="news-content">
                <p className="eyebrow">
                  {a.category} · {formatJournalDate(a.published_at)}
                </p>
                <h3>{a.title}</h3>
                <p>{a.excerpt}</p>
                {a.author_name && <p className="news-byline">By {a.author_name}</p>}
                <Link to="/journal/$slug" params={{ slug: a.slug }}>
                  Read more <ArrowRight size={15} />
                </Link>
              </div>
            </article>
          ))}
          {!latest?.length &&
            news.map(([cat, title, excerpt, date, pos], i) => (
              <article className={i === 0 ? "news-card news-lead" : "news-card"} key={title}>
                <div className="news-image">
                  <img src={editorialImage} className={pos} alt="" loading="lazy" />
                </div>
                <div className="news-content">
                  <p className="eyebrow">
                    {cat} · {date}
                  </p>
                  <h3>{title}</h3>
                  <p>{excerpt}</p>
                  <Link to="/journal">
                    Read more <ArrowRight size={15} />
                  </Link>
                </div>
              </article>
            ))}
        </div>
      </Reveal>
    </section>
  );
}

function Events() {
  return (
    <section className="events" id="events">
      <Reveal>
        <SectionHeading
          eyebrow="Good vibes & great people"
          title="EVENTS & PROMOTIONS"
          action="View all"
          href="/events"
        />
        <div className="promo-grid">
          {homeEventsAndPromotions(3).map((item) => (
            <article className="promo-card" key={item.slug}>
              <img
                src={item.image}
                alt={item.imageAlt}
                width={item.width}
                height={item.height}
                loading="lazy"
              />
              <div className="promo-body">
                <p className="promo-tag">
                  {item.kind} · {item.tag}
                </p>
                <h3>{item.title}</h3>
                <p className="promo-meta">
                  <CalendarDays size={14} aria-hidden="true" />
                  {item.when}
                </p>
                <p className="promo-copy">{item.copy}</p>
                {item.post && (
                  <a className="promo-more" href={`/events/${item.slug}`}>
                    See all the deals
                  </a>
                )}
              </div>
            </article>
          ))}
        </div>
      </Reveal>
    </section>
  );
}

function StoreVideo() {
  const videoRef = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        if (entry.isIntersecting) void video.play().catch(() => {});
        else video.pause();
      },
      { threshold: 0.4 },
    );
    observer.observe(video);
    return () => observer.disconnect();
  }, []);
  return (
    <video
      ref={videoRef}
      poster={storeVideoPoster}
      muted
      loop
      playsInline
      preload="metadata"
      aria-label="Inside the CannaPlug Pretoria dispensary"
    >
      <source src={storeVideoWebm} type="video/webm" />
      <source src={storeVideoMp4} type="video/mp4" />
    </video>
  );
}

function ContactSection() {
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [error, setError] = useState<string | null>(null);
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    setState("sending");
    setError(null);
    try {
      await submitContactFn({
        data: {
          name: String(f.get("name") ?? ""),
          email: String(f.get("email") ?? ""),
          subject: String(f.get("subject") ?? ""),
          message: String(f.get("message") ?? ""),
          website: String(f.get("website") ?? ""),
        },
      });
      form.reset();
      setState("sent");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
      setState("error");
    }
  };
  return (
    <section className="contact" id="contact">
      <Reveal className="contact-grid">
        <div className="contact-info">
          <p className="eyebrow">Contact us</p>
          <h2>
            WE'RE HERE
            <br />
            <em>TO HELP.</em>
          </h2>
          <p>Questions, recommendations or a first visit? Speak to our team.</p>
          <ul>
            <li>
              <Phone size={18} />
              <a href="tel:+27682912107">+27 68 291 2107</a>
            </li>
            <li>
              <Mail size={18} />
              <a href="mailto:info@cannaplug012.co.za">info@cannaplug012.co.za</a>
            </li>
            <li>
              <MapPin size={18} />
              <span>Shop 002, One On Mutual, Pretoria Central</span>
            </li>
            <li>
              <Clock3 size={18} />
              <span>Mon–Fri 09:00–19:00 · Sat 09:00–20:00 · Sun 09:00–15:00</span>
            </li>
          </ul>
          <a
            className="direction-link"
            href="https://maps.google.com/?q=One+On+Mutual+Pretoria"
            target="_blank"
            rel="noreferrer"
          >
            Get directions <ArrowRight size={16} />
          </a>
        </div>
        <div className="store-panel">
          <StoreVideo />
          <span>
            <Play size={18} fill="currentColor" /> Visit CannaPlug Pretoria
          </span>
        </div>
        <form onSubmit={submit}>
          <div>
            <label>
              Name
              <input required name="name" minLength={2} maxLength={120} placeholder="Your name" />
            </label>
            <label>
              Email
              <input
                required
                name="email"
                type="email"
                maxLength={254}
                placeholder="you@example.com"
              />
            </label>
          </div>
          <label>
            Subject
            <input
              required
              name="subject"
              minLength={2}
              maxLength={200}
              placeholder="How can we help?"
            />
          </label>
          <label>
            Message
            <textarea
              required
              name="message"
              minLength={5}
              maxLength={4000}
              rows={5}
              placeholder="Write your message…"
            />
          </label>
          {/* honeypot: hidden from people, irresistible to bots */}
          <input
            name="website"
            tabIndex={-1}
            autoComplete="off"
            aria-hidden="true"
            style={{ position: "absolute", left: "-9999px", height: 0, width: 0, opacity: 0 }}
          />
          <Button type="submit" disabled={state === "sending"}>
            {state === "sent" ? (
              <>
                <Check size={16} /> Message sent
              </>
            ) : (
              <>
                {state === "sending" ? "Sending…" : "Send message"} <ArrowRight size={16} />
              </>
            )}
          </Button>
          {state === "sent" && (
            <small>Thanks — we have received your message and emailed you a confirmation.</small>
          )}
          {state === "error" && <small role="alert">{error}</small>}
        </form>
      </Reveal>
    </section>
  );
}

function NewsletterForm() {
  const [state, setState] = useState<"idle" | "sending" | "done" | "error">("idle");
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    setState("sending");
    try {
      await subscribeNewsletterFn({
        data: { email: String(f.get("email") ?? ""), website: String(f.get("website") ?? "") },
      });
      form.reset();
      setState("done");
    } catch {
      setState("error");
    }
  };
  return (
    <form onSubmit={submit}>
      <input
        aria-label="Email address"
        name="email"
        required
        type="email"
        maxLength={254}
        placeholder="Email address"
      />
      <input
        name="website"
        tabIndex={-1}
        autoComplete="off"
        aria-hidden="true"
        style={{ position: "absolute", left: "-9999px", height: 0, width: 0, opacity: 0 }}
      />
      <Button type="submit" disabled={state === "sending"}>
        {state === "done" ? "Joined" : "Join"} <ArrowRight size={15} />
      </Button>
      {state === "done" && (
        <small role="status">Thanks — check your inbox for a welcome email.</small>
      )}
      {state === "error" && (
        <small role="alert">Could not subscribe just now. Please try again.</small>
      )}
    </form>
  );
}

const footerExploreLinks: [string, string][] = [
  ["Shop", "/shop"],
  ["Menu", "/#categories"],
  ["Events & Promotions", "/events"],
  ["Journal", "/journal"],
  ["Rewards", "/rewards"],
  ["About", "/about"],
  ["Contact", "/#contact"],
];

const footerInfoLinks: [string, string][] = [
  ["FAQs", "/faq"],
  ["Privacy Policy", "/privacy-policy"],
  ["Terms of Service", "/terms-of-service"],
  ["Refund Policy", "/refund-policy"],
  ["Delivery Policy", "/delivery-policy"],
];

const INSTAGRAM_URL = "https://instagram.com/cannaplug_012";
const WHATSAPP_CHANNEL_URL = "https://whatsapp.com/channel/0029Vb8vaazDJ6H8OHue3E3Z";

function WhatsAppIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false">
      <path d="M12.04 2a9.9 9.9 0 0 0-8.47 14.99L2 22l5.17-1.35A9.9 9.9 0 1 0 12.04 2Zm0 18.1a8.2 8.2 0 0 1-4.18-1.14l-.3-.18-3.07.8.82-2.99-.2-.31a8.2 8.2 0 1 1 6.93 3.82Zm4.5-6.13c-.25-.12-1.46-.72-1.69-.8-.23-.08-.39-.12-.56.12-.16.25-.64.8-.78.97-.14.16-.29.18-.54.06a6.7 6.7 0 0 1-1.98-1.22 7.4 7.4 0 0 1-1.37-1.7c-.14-.25-.02-.38.1-.5.11-.11.25-.29.37-.43.12-.14.16-.25.25-.41.08-.17.04-.31-.02-.43-.06-.12-.56-1.35-.77-1.85-.2-.48-.4-.42-.56-.42h-.47c-.16 0-.43.06-.65.31-.23.25-.86.84-.86 2.05s.88 2.38 1 2.55c.12.16 1.73 2.64 4.2 3.7.59.26 1.05.41 1.4.52.59.19 1.13.16 1.55.1.47-.07 1.46-.6 1.66-1.17.2-.58.2-1.07.14-1.17-.06-.1-.23-.16-.48-.29Z" />
    </svg>
  );
}

export function Footer() {
  const [responsibleOpen, setResponsibleOpen] = useState(false);
  return (
    <footer>
      <ResponsibleConsumptionDialog open={responsibleOpen} onOpenChange={setResponsibleOpen} />
      <div className="footer-main">
        <div className="footer-brand">
          <Logo inverse />
          <h2>
            GOOD PLANTS.
            <br />
            GREAT PEOPLE.
          </h2>
          <p>Premium cannabis, curated with care in Pretoria.</p>
        </div>
        <div>
          <h3>Explore</h3>
          {footerExploreLinks.map(([label, href]) => (
            <a href={href} key={label}>
              {label}
            </a>
          ))}
        </div>
        <div>
          <h3>Information</h3>
          {footerInfoLinks.map(([label, href]) => (
            <a href={href} key={label}>
              {label}
            </a>
          ))}
          <button
            type="button"
            className="footer-link-button"
            onClick={() => setResponsibleOpen(true)}
          >
            Responsible consumption
          </button>
        </div>
        <div className="newsletter">
          <h3>Stay connected</h3>
          <p>Get the latest stories, events and CannaPlug news.</p>
          <NewsletterForm />
          <ul className="app-badges" aria-label="Mobile apps">
            <li>
              <Smartphone aria-hidden="true" size={18} />
              <span>
                <small>Coming soon to the</small>
                <strong>App Store</strong>
              </span>
            </li>
            <li>
              <Smartphone aria-hidden="true" size={18} />
              <span>
                <small>Coming soon to</small>
                <strong>Google Play</strong>
              </span>
            </li>
          </ul>
          <div className="socials">
            <a aria-label="Instagram" href={INSTAGRAM_URL} target="_blank" rel="noreferrer">
              <Instagram />
            </a>
            <a
              aria-label="WhatsApp Channel"
              href={WHATSAPP_CHANNEL_URL}
              target="_blank"
              rel="noreferrer"
            >
              <WhatsAppIcon />
            </a>
          </div>
        </div>
      </div>
      <div className="footer-bottom">
        <span>18+ · Consume responsibly</span>
        <span>
          Licensed Medical Cannabis Dispensary · SAHPRA Section 21 Authorised · Registration No.
          2026/047873/07
        </span>
        <span>© 2026 CannaPlug™</span>
      </div>
    </footer>
  );
}

function FloatingBottomNav() {
  return (
    <motion.nav
      className="floating-nav"
      aria-label="Quick navigation"
      initial={{ y: 80, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ delay: 0.8, type: "spring" }}
    >
      <Link to="/">
        <Store />
        <span>Home</span>
      </Link>
      <Link to="/shop">
        <ShoppingBag />
        <span>Shop</span>
      </Link>
      <Link to="/" className="float-leaf" aria-label="CannaPlug home">
        <Leaf fill="currentColor" />
      </Link>
      <Link to="/events">
        <CalendarDays />
        <span>Events</span>
      </Link>
      <Link to="/journal" className="desktop-float">
        <Newspaper />
        <span>Journal</span>
      </Link>
      <Link to="/account" className="mobile-float">
        <CircleUserRound />
        <span>Account</span>
      </Link>
    </motion.nav>
  );
}

export function CannaPlugHome() {
  const { data: catalogue, failed } = useHomeCatalogue();
  return (
    <div className="site">
      <StoryNavigation />
      <Header />
      <main>
        <Hero />
        <Categories catalogue={catalogue} />
        <Products catalogue={catalogue} failed={failed} />
        <CampaignBanner />
        <ExperienceSection />
        <Newsroom />
        <Events />
        <ContactSection />
      </main>
      <Footer />
      <FloatingBottomNav />
    </div>
  );
}
