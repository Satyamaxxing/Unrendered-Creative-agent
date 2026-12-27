import { BRAND_NAME } from "@/lib/client/constants";
import { ArrowUpIcon, UnrenderedMark } from "./icons";
import { RevealOnScroll } from "./ui/reveal-on-scroll";
import styles from "./editorial-footer.module.css";

const wordmark = BRAND_NAME.replace(/\.$/, "");

export function EditorialFooter({ onCreate }: { onCreate: () => void }) {
  return (
    <footer id="closing-cta" className={styles.footer}>
      <div className={styles.inner}>
        <RevealOnScroll className={styles.invitation} durationMs={520}>
          <h2 id="closing-cta-heading" className="font-display">
            Your next idea is<br /> still {BRAND_NAME}
          </h2>
          <button type="button" onClick={onCreate} className={styles.cta}>
            Create a visual <ArrowUpIcon className="size-[1em] rotate-90" />
          </button>
        </RevealOnScroll>

        <RevealOnScroll className={styles.columns} durationMs={520}>
          <div className={styles.identity}>
            <div className={`font-display ${styles.brand}`}>
              <UnrenderedMark className={styles.mark} />
              <span>{wordmark}<span className={styles.period}>.</span></span>
            </div>
            <p>A conversational creative studio.</p>
          </div>

          <nav aria-labelledby="footer-studio">
            <h3 id="footer-studio" className="font-display">Studio</h3>
            <button type="button" onClick={onCreate}>Create a visual</button>
            <a href="#collection">Creative collection</a>
            <a href="#how-it-works">How it works</a>
          </nav>

          <nav aria-labelledby="footer-explore">
            <h3 id="footer-explore" className="font-display">Explore</h3>
            <a href="#takes">Image refinement</a>
            <a href="#motion">Motion studies</a>
            <a href="#models">AI models</a>
            <a href="#faq">FAQ</a>
          </nav>

          <div className={styles.about}>
            <h3 className="font-display">About</h3>
            <p>Powered by fal Agent SDK</p>
            <p>Created by Satyam Kumar</p>
          </div>
        </RevealOnScroll>

        <div className={styles.meta}>
          <small>© 2026 {BRAND_NAME}</small>
          <a href="#top">Back to top <ArrowUpIcon className="size-[1.1em]" /></a>
        </div>
      </div>

      <RevealOnScroll durationMs={620}>
        <svg
          viewBox="0 0 1530 250"
          aria-hidden="true"
          className={`font-display ${styles.wordmark}`}
        >
          <text x="-6" y="242" fontSize="320" textLength="1482" lengthAdjust="spacingAndGlyphs">
            {wordmark}
          </text>
          <circle cx="1505" cy="218" r="24" className={styles.period} />
        </svg>
      </RevealOnScroll>
    </footer>
  );
}
