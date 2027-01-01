# MENG 364 Graphical Solver

An interactive tool for Chapters 3 and 4 of MENG 364 Machine Dynamics. It solves the 23 slide problems graphically, one step at a time: velocity and acceleration diagrams, force polygons, and the size and direction of every ω, α, force and torque. Every given number can be changed.

It is one file, `index.html`. It needs no internet, account or installation. On GitHub, the file is in the `delivery` folder.

## Open it
Double-click `index.html`. It opens in the browser. Choose a problem from the list at the top left, then press **Next**.

- **Solution** shows the worked steps.
- **Try it yourself** asks the student for each value and direction, and gives hints.
- **Quiz** makes new numbers each time.
- **Report** prints the full solution on A4, or saves it as a PDF.

## Give it to students
- **Blackboard:** add `index.html` to the course content as a file. Ask students to download it and open it from their own device, because some course sites block printing and copying inside their own window.
- **Link:** the same page is online at https://zyadban.github.io/meng364-graphical-solver/

## Hand out your own version of a problem
1. Open the problem and press **Change the numbers**.
2. Type the new values. If the mechanism cannot be built, the tool says why and marks the values to change.
3. Copy the **problem code** at the bottom of that panel, for example `3.10:OA=320,w2=-12`.
4. Send the code. Students open the problem list and paste it at the bottom, under "Have a problem or quiz code?".

For speeds and torques in a code, a minus sign means clockwise. On the public page, **Copy link** gives a link that opens the same numbers directly.

## Give everyone the same quiz
Open **Quiz** and copy the quiz code at the bottom, for example `Q3.10-7F3KD`. Students open it from the problem list in the same way. The same code always gives the same questions. The tool does not record marks. Each student sees only their own score, so it suits practice, not graded exams.

## How the answers are checked
Each answer is calculated twice, by two different methods: once from the drawing, and once from the constraint equations of the mechanism. If they differ by more than 0.1%, the tool shows no answer and says so. Try it yourself accepts answers within 2%, to allow for reading a drawing.

Based on the MENG 364 course material of Dr. Ayman Sadoun. Developed by Zeyad Khalid Banuwas.
