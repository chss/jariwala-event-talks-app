import os
import json
import datetime
import requests
import xml.etree.ElementTree as ET
from flask import Flask, render_template, jsonify, request
from bs4 import BeautifulSoup

app = Flask(__name__)

FEED_URL = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"
CACHE_FILE = "release_notes_cache.json"

def fetch_and_parse_feed():
    """Fetches the XML Atom feed and parses it into a clean JSON structure."""
    try:
        response = requests.get(FEED_URL, timeout=15)
        if response.status_code != 200:
            raise Exception(f"Failed to fetch feed, status code: {response.status_code}")
        
        content = response.content
        root = ET.fromstring(content)
        ns = {"atom": "http://www.w3.org/2005/Atom"}
        
        # Get overall feed info
        feed_title = root.find("atom:title", ns)
        feed_title_text = feed_title.text if feed_title is not None else "BigQuery Release Notes"
        
        entries = root.findall("atom:entry", ns)
        parsed_entries = []
        
        for entry in entries:
            title_elem = entry.find("atom:title", ns)
            date_str = title_elem.text if title_elem is not None else "Unknown Date"
            
            updated_elem = entry.find("atom:updated", ns)
            updated_str = updated_elem.text if updated_elem is not None else ""
            
            link_elem = entry.find("atom:link", ns)
            link = link_elem.attrib.get('href') if link_elem is not None else ""
            
            content_elem = entry.find("atom:content", ns)
            content_html = content_elem.text if content_elem is not None else ""
            
            # Parse HTML content into sections by <h3> tags
            soup = BeautifulSoup(content_html, 'html.parser')
            updates = []
            
            current_type = None
            current_content = []
            
            for child in soup.contents:
                if hasattr(child, 'name') and child.name == 'h3':
                    if current_type is not None:
                        updates.append({
                            'type': current_type,
                            'content': ''.join(str(e) for e in current_content).strip()
                        })
                    current_type = child.get_text().strip()
                    current_content = []
                else:
                    current_content.append(child)
            
            # Append the last section
            if current_type is not None:
                updates.append({
                    'type': current_type,
                    'content': ''.join(str(e) for e in current_content).strip()
                })
            
            # If no <h3> tags were found but there is HTML content, classify it as a general "Update"
            if not updates and content_html.strip():
                updates.append({
                    'type': 'Update',
                    'content': content_html.strip()
                })
            
            # Clean up empty or whitespace-only updates
            updates = [u for u in updates if u['content'].strip()]
            
            parsed_entries.append({
                'date': date_str,
                'updated': updated_str,
                'link': link,
                'updates': updates
            })
            
        feed_data = {
            'title': feed_title_text,
            'last_fetched': datetime.datetime.now(datetime.timezone.utc).isoformat(),
            'entries': parsed_entries
        }
        
        # Save to cache
        with open(CACHE_FILE, 'w', encoding='utf-8') as f:
            json.dump(feed_data, f, ensure_ascii=False, indent=2)
            
        return feed_data, None
        
    except Exception as e:
        return None, str(e)

def get_release_notes(force_refresh=False):
    """Retrieves release notes. Returns from cache if available unless force_refresh is True."""
    if not force_refresh and os.path.exists(CACHE_FILE):
        try:
            with open(CACHE_FILE, 'r', encoding='utf-8') as f:
                feed_data = json.load(f)
            # Add a flag indicating this came from cache
            feed_data['from_cache'] = True
            return feed_data, None
        except Exception as e:
            # If cache reading fails, fall back to fetching
            pass
            
    # Fetch fresh data
    feed_data, error = fetch_and_parse_feed()
    if feed_data:
        feed_data['from_cache'] = False
        return feed_data, None
    return None, error

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/notes')
def api_notes():
    force_refresh = request.args.get('refresh', 'false').lower() == 'true'
    feed_data, error = get_release_notes(force_refresh=force_refresh)
    
    if error:
        # If refreshing fails but cache exists, return cache with error message
        if os.path.exists(CACHE_FILE):
            try:
                with open(CACHE_FILE, 'r', encoding='utf-8') as f:
                    feed_data = json.load(f)
                feed_data['from_cache'] = True
                feed_data['warning'] = f"Failed to refresh data: {error}. Showing cached version."
                return jsonify(feed_data)
            except Exception:
                pass
        return jsonify({'error': error}), 500
        
    return jsonify(feed_data)

@app.route('/api/refresh', methods=['POST'])
def api_refresh():
    feed_data, error = fetch_and_parse_feed()
    if error:
        if os.path.exists(CACHE_FILE):
            try:
                with open(CACHE_FILE, 'r', encoding='utf-8') as f:
                    feed_data = json.load(f)
                feed_data['from_cache'] = True
                feed_data['warning'] = f"Failed to refresh data: {error}. Showing cached version."
                return jsonify(feed_data)
            except Exception:
                pass
        return jsonify({'error': error}), 500
        
    feed_data['from_cache'] = False
    return jsonify(feed_data)

if __name__ == '__main__':
    # Listen on localhost:5000 by default
    app.run(host='127.0.0.1', port=5000, debug=True)
