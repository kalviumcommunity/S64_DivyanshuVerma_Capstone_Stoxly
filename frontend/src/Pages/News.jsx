import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Lines from '../components/Lines';
import { api } from '../lib/api';
import './News.css';

// Headlines arrive with entities such as &#39; in them.
const plain = (text) => new DOMParser().parseFromString(text || '', 'text/html').documentElement.textContent;
const when = (date) => new Date(date).toLocaleString('en-GB', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });

function Story({ story, held }) {
  const picture = story.images?.find((image) => image.size === 'large');
  return (
    <li className="story" data-see>
      <a href={story.url} target="_blank" rel="noopener noreferrer" className="rise">
        {picture && <span className="story-picture"><img src={picture.url} alt="" loading="lazy" /></span>}
        <h2>{plain(story.headline)}</h2>
        <p className="story-summary">{plain(story.summary)}</p>
        <p className="story-source">
          <b>{story.symbols.filter((symbol) => held.includes(symbol)).join(', ')}</b> {story.author}, {story.source}, {when(story.created_at)}
        </p>
      </a>
    </li>
  );
}

export default function News({ portfolio: { holdings }, groups }) {
  const [news, setNews] = useState(null);
  const [error, setError] = useState(null);
  const [only, setOnly] = useState('');
  const held = groups.map((g) => g.symbol);
  const symbols = [...held].sort().join();

  useEffect(() => {
    if (!symbols) return undefined;
    let gone = false;
    api(`/api/news?symbols=${symbols}`).then((found) => { if (!gone) setNews(found); }, (reason) => { if (!gone) setError(reason); });
    return () => { gone = true; };
  }, [symbols]);

  // The server lists a story once under every share it mentions.
  const stories = [...new Map(Object.values(news || {}).flat().map((story) => [story.id, story])).values()]
    .filter((story) => !only || story.symbols.includes(only))
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
  const told = held.filter((symbol) => news?.[symbol]?.length);

  return (
    <section className="news">
      <header data-see>
        <h1><Lines of={['News about', 'your shares']} /></h1>
        {told.length > 1 && (
          <div className="chips" role="group" aria-label="Show news about">
            {['', ...told].map((symbol) => (
              <button key={symbol} type="button" aria-pressed={only === symbol} onClick={() => setOnly(symbol)}>{symbol || 'All shares'}</button>
            ))}
          </div>
        )}
      </header>
      {stories.length > 0 ? <ul className="stories">{stories.map((story) => <Story key={story.id} story={story} held={held} />)}</ul> : (
        <p role="status">
          {error ? error.message
            : holdings && !held.length ? <>Add a share on the <Link to="/dashboard" className="link">overview</Link>, and the headlines about it appear here.</>
              : news ? 'No headlines about your shares right now.' : 'Fetching the headlines.'}
        </p>
      )}
    </section>
  );
}
