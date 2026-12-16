import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { runInNewContext } from 'node:vm'

const script = readFileSync(new URL('../public/project-data.js', import.meta.url), 'utf8')
const projectData = runInNewContext(script + '\nprojectData', { decodeURIComponent })

function projectWithPoster(poster) {
  const clip = { id: 'walkthrough', type: 'video/mp4', url: '/media/tour.mp4' }
  const photo = { id: 'photo', type: 'image/jpeg', url: '/media/photo.jpg' }
  return projectData.normalize({
    projects: [{ cover: clip, files: [photo, clip] }],
    media: {
      [clip.url]: {
        images: [{ width: 1800, url: '/media/tour.jpg' }],
        video: { gallery: { url: '/assets/cover.mp4', poster } },
      },
    },
  })[0]
}

test('a gallery-specific poster leaves the full-width video, poster and case order intact', () => {
  const { cover, caseMedia } = projectWithPoster('/assets/cover.jpg')
  assert.equal(cover.preview, '/assets/cover.mp4')
  assert.equal(cover.poster, '/assets/cover.jpg')
  assert.equal(caseMedia[0].original, '/media/photo.jpg')
  assert.equal(caseMedia[1].key, cover.key)
  assert.equal(caseMedia[1].display, '/media/tour.mp4')
  assert.equal(caseMedia[1].poster, '/media/tour.jpg')
})

test('missing or invalid gallery posters fall back to the original poster', () => {
  for (const poster of [undefined, '/assets/../bad.jpg', 'https://example.com/image.jpg']) {
    assert.equal(projectWithPoster(poster).cover.poster, '/media/tour.jpg')
  }
})
