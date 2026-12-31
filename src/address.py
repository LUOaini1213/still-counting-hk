"""The public address of the page, at one place for every Python file. The page itself uses relative addresses only. site/index.html and
site/film.html hold it once more, in og:image, because the picture for links needs a whole address; tests/address.test.mjs compares them."""
import urllib.parse

PAGE = 'https://luoaini1213.github.io/still-counting-hk/'
PATH = urllib.parse.urlparse(PAGE).path  # /still-counting-hk/: the local servers and the browser checks use the same folder
FILM = PAGE + 'film.html'
