import { useTranslations } from "next-intl";
import Image from "next/image";
import BrowserText from "@/components/BrowserText";
import Section from "@/components/Section";
import Title from "@/components/Title";
import { people } from "@/lib/people";
import henric from "@/public/people/henric.webp";
import vanja from "@/public/people/vanja.webp";
import styles from "./People.module.css";
import Write from "./Write";

const photos = { vanja, henric };

// Who is behind Uhoh: the heading, and a card with a photo for each of us. Screen readers say whom
// the photo shows.
export default function People() {
  const t = useTranslations("People");

  return (
    <Section id="people">
      <div className={`thirds ${styles.people}`}>
        <div className={styles.about}>
          <Title of="People" />
          <p className="lead">{t("text")}</p>
        </div>
        {people.map(({ id, name, title, phone, linkedIn }) => (
          <article className={styles.card} key={id}>
            <div className={styles.photo}>
              <Image src={photos[id]} alt={t("photo", { name })} />
              <BrowserText parts={["Write", "Fields"]}>
                <Write to={id} name={name.split(" ")[0]} />
              </BrowserText>
            </div>
            <div className={styles.text}>
              <h3>{title ? `${name}, ${title}` : name}</h3>
              <p className={styles.role}>{t(`${id}.role`)}</p>
              <p>{t(`${id}.text`)}</p>
              <p className={styles.links}>
                <a className="easy-tap" href={`tel:${phone.replaceAll(" ", "")}`}>
                  {phone}
                </a>
                <a className="easy-tap" href={linkedIn} aria-label={t("linkedIn.label", { name })}>
                  {t("linkedIn.text")}
                </a>
              </p>
            </div>
          </article>
        ))}
      </div>
    </Section>
  );
}
