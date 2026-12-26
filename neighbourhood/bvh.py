"""Reads recordings of motion in BVH: how every joint is turned against the first picture, and where it is.

The files of the CMU library stand with stretched arms in their first picture and look along z.
"""
import numpy as np

# From x, y, z of the file to ahead, up and right of the viewer.
seen = np.array([[0, 0, 1], [0, 1, 0], [-1, 0, 0]], float)


def about(axis, degrees):
    a = np.radians(degrees)
    c, s = np.cos(a), np.sin(a)
    m = np.zeros((len(a), 3, 3))
    i, (j, k) = axis, [(1, 2), (2, 0), (0, 1)][axis]
    m[:, i, i] = 1
    m[:, j, j] = m[:, k, k] = c
    m[:, j, k], m[:, k, j] = -s, s
    return m


def read(path):
    """Names of the joints, their turns against the first picture, their places, and pictures a second."""
    lines = path.read_text().split("\n")
    names, carriers, offsets, channels, stack = [], [], [], [], []
    at = 0
    while not lines[at].startswith("MOTION"):
        word = lines[at].split()
        if word and word[0] in ("ROOT", "JOINT"):
            names.append(word[1])
            carriers.append(stack[-1] if stack else -1)
        elif word and word[0] == "End":
            names.append(None)
            carriers.append(stack[-1])
            channels.append([])
        elif word and word[0] == "{":
            stack.append(len(names) - 1)
        elif word and word[0] == "}":
            stack.pop()
        elif word and word[0] == "OFFSET":
            offsets.append([float(v) for v in word[1:]])
        elif word and word[0] == "CHANNELS":
            channels.append(word[2:])
        at += 1
    rate = 1 / float(lines[at + 2].split(":")[1])
    values = np.array([[float(v) for v in line.split()] for line in lines[at + 3 :] if line.strip()])
    turns, places, column = [], [], 0
    for k, own in enumerate(channels):
        turn = np.tile(np.eye(3), (len(values), 1, 1))
        move = np.tile(offsets[k], (len(values), 1))
        for channel in own:
            axis = "XYZ".index(channel[0])
            if channel.endswith("position"):
                move[:, axis] = values[:, column]
            else:
                turn = turn @ about(axis, values[:, column])
            column += 1
        c = carriers[k]
        turns.append(turn if c < 0 else turns[c] @ turn)
        places.append(move if c < 0 else places[c] + (turns[c] @ move[..., None])[..., 0])
    turns, places = np.array(turns).swapaxes(0, 1), np.array(places).swapaxes(0, 1)
    keep = [k for k, name in enumerate(names) if name]
    against = seen @ (turns @ turns[0].transpose(0, 2, 1)) @ seen.T
    return [names[k] for k in keep], against[:, keep], (places @ seen.T)[:, keep], rate
